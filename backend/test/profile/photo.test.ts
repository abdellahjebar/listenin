import type { Express } from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProfilePhotoModel } from '../../src/modules/profile/profile-photo.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';

useTestDatabase();

let app: Express;

beforeEach(() => {
  app = createTestApp();
});

/** Une photo de téléphone : 1200 × 800, avec position GPS, appareil et orientation. */
async function phonePhoto(): Promise<Buffer> {
  return sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 200, g: 80, b: 40 } },
  })
    .jpeg()
    .withExif({
      IFD0: { Make: 'Téléphone', Model: 'Modèle secret', Orientation: '6' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '43/1 42/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '7/1 15/1 0/1',
      },
    })
    .toBuffer();
}

const image = (width: number, height: number, format: 'png' | 'webp' | 'gif' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#008080' } })
    .toFormat(format)
    .toBuffer();

const put = (cookie: string | undefined, file: Buffer | null, name = 'photo.jpg') => {
  const req = request(app).put('/api/profiles/me/photo').set('Origin', TEST_ORIGIN);
  if (cookie) {
    req.set('Cookie', cookie);
  }
  return file ? req.attach('photo', file, name) : req;
};

async function memberIdOf(cookie: string): Promise<string> {
  const res = await request(app).get('/api/sessions/current').set('Cookie', cookie);
  return (res.body as { id: string }).id;
}

describe('A42 : changer sa photo de profil (ADR 0020)', () => {
  it('une photo de téléphone : ré-encodée en carrés WebP, sans aucune métadonnée (GPS compris)', async () => {
    const cookie = await signUp(app);
    const original = await phonePhoto();
    expect((await sharp(original).metadata()).exif).toBeDefined();

    const res = await put(cookie, original);

    expect(res.status).toBe(200);
    const version = (res.body as { photoVersion: string }).photoVersion;
    expect(version).toMatch(/^[A-Za-z0-9_-]{16}$/);

    const memberId = await memberIdOf(cookie);
    for (const size of [96, 256, 512]) {
      const photo = await request(app)
        .get(`/api/profiles/${memberId}/photo/${version}?size=${size}`)
        .set('Cookie', cookie)
        .buffer(true)
        .parse((response, done) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => done(null, Buffer.concat(chunks)));
        });
      expect(photo.status).toBe(200);
      const body = photo.body as Buffer;
      const metadata = await sharp(body).metadata();
      expect(metadata).toMatchObject({ format: 'webp', width: size, height: size });
      expect(metadata.exif).toBeUndefined();
      expect(metadata.xmp).toBeUndefined();
      expect(metadata.icc).toBeUndefined();
      expect(body.includes(Buffer.from('Modèle secret'))).toBe(false);
    }
  });

  it('le profil, la session et les résumés portent la version ; une nouvelle photo la change', async () => {
    const cookie = await signUp(app);
    const first = (await put(cookie, await image(400, 400))).body as { photoVersion: string };

    const mine = await request(app).get('/api/profiles/me').set('Cookie', cookie);
    expect(mine.body).toMatchObject({ photoVersion: first.photoVersion });
    const session = await request(app).get('/api/sessions/current').set('Cookie', cookie);
    expect(session.body).toMatchObject({ photoVersion: first.photoVersion });

    const second = (await put(cookie, await image(300, 500, 'webp'))).body as {
      photoVersion: string;
    };
    expect(second.photoVersion).not.toBe(first.photoVersion);
    expect(await ProfilePhotoModel.countDocuments()).toBe(1);

    // L'ancienne adresse ne sert plus rien.
    const memberId = await memberIdOf(cookie);
    const stale = await request(app)
      .get(`/api/profiles/${memberId}/photo/${first.photoVersion}`)
      .set('Cookie', cookie);
    expect(stale.status).toBe(404);
  });

  it('servie avec un cache d’un an, un type exact, nosniff et une CSP fermée', async () => {
    const cookie = await signUp(app);
    const { photoVersion } = (await put(cookie, await image(200, 200))).body as {
      photoVersion: string;
    };
    const memberId = await memberIdOf(cookie);
    const other = await signUp(app, { ...MEMBER, email: 'max@example.com', name: 'Max Roach' });

    const res = await request(app)
      .get(`/api/profiles/${memberId}/photo/${photoVersion}`)
      .set('Cookie', other);

    expect(res.status).toBe(200);
    expect(res.headers).toMatchObject({
      'content-type': 'image/webp',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    });
  });

  it('A6 : un visiteur ne voit pas la photo (401), une taille hors liste est refusée (400)', async () => {
    const cookie = await signUp(app);
    const { photoVersion } = (await put(cookie, await image(200, 200))).body as {
      photoVersion: string;
    };
    const memberId = await memberIdOf(cookie);

    const visitor = await request(app).get(`/api/profiles/${memberId}/photo/${photoVersion}`);
    expect(visitor.status).toBe(401);
    const odd = await request(app)
      .get(`/api/profiles/${memberId}/photo/${photoVersion}?size=1000`)
      .set('Cookie', cookie);
    expect(odd.status).toBe(400);
  });

  it('retirer sa photo : les initiales reviennent, l’image disparaît', async () => {
    const cookie = await signUp(app);
    const { photoVersion } = (await put(cookie, await image(200, 200))).body as {
      photoVersion: string;
    };

    const res = await request(app)
      .delete('/api/profiles/me/photo')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie);

    expect(res.status).toBe(204);
    const mine = await request(app).get('/api/profiles/me').set('Cookie', cookie);
    expect(mine.body).toMatchObject({ photoVersion: null });
    expect(await ProfilePhotoModel.countDocuments()).toBe(0);
    const gone = await request(app)
      .get(`/api/profiles/${await memberIdOf(cookie)}/photo/${photoVersion}`)
      .set('Cookie', cookie);
    expect(gone.status).toBe(404);
  });
});

describe('A42 : fichiers refusés (ADR 0020, OWASP)', () => {
  const codeOf = (res: request.Response) => (res.body as { error: { code: string } }).error.code;

  it('un faux JPEG (texte renommé), un SVG, un GIF : 415, reconnus par le contenu', async () => {
    const cookie = await signUp(app);
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><script>alert(1)</script></svg>',
    );

    for (const [file, name] of [
      [Buffer.from('ceci n’est pas une image'), 'photo.jpg'],
      [svg, 'photo.png'],
      [await image(300, 300, 'gif'), 'photo.jpg'],
    ] as const) {
      const res = await put(cookie, file, name);
      expect(res.status).toBe(415);
      expect(codeOf(res)).toBe('UnsupportedImageFormat');
    }
    expect(await ProfilePhotoModel.countDocuments()).toBe(0);
  });

  it('trop petite (moins de 128 px), tronquée : 422 ; plus de 8 Mo : 413', async () => {
    const cookie = await signUp(app);

    const small = await put(cookie, await image(127, 400));
    expect([small.status, codeOf(small)]).toEqual([422, 'ImageTooSmall']);

    const whole = await phonePhoto();
    const truncated = await put(cookie, whole.subarray(0, Math.floor(whole.length / 2)));
    expect([truncated.status, codeOf(truncated)]).toEqual([422, 'UnreadableImage']);

    const heavy = Buffer.concat([await image(200, 200), Buffer.alloc(8 * 1024 * 1024)]);
    const tooHeavy = await put(cookie, heavy);
    expect([tooHeavy.status, codeOf(tooHeavy)]).toEqual([413, 'PhotoTooLarge']);
  });

  it('une image qui annonce plus de 40 mégapixels : 422, sans la décoder', async () => {
    const cookie = await signUp(app);
    // 8000 × 6000 = 48 mégapixels, quelques Ko une fois compressée.
    const huge = await sharp({
      create: { width: 8000, height: 6000, channels: 3, background: '#000' },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const res = await put(cookie, huge);

    expect([res.status, codeOf(res)]).toEqual([422, 'ImageTooLarge']);
  });

  it('sans fichier, sous un autre nom, ou pas en multipart : 400 ou 415 ; un visiteur : 401', async () => {
    const cookie = await signUp(app);

    const missing = await request(app)
      .put('/api/profiles/me/photo')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .field('autre', 'x');
    expect([missing.status, codeOf(missing)]).toEqual([400, 'ValidationError']);

    const wrongName = await request(app)
      .put('/api/profiles/me/photo')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .attach('image', await image(200, 200), 'photo.png');
    expect(wrongName.status).toBe(400);

    const json = await request(app)
      .put('/api/profiles/me/photo')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .send({ photo: 'x' });
    expect([json.status, codeOf(json)]).toEqual([415, 'UnsupportedMediaType']);

    expect((await put(undefined, await image(200, 200))).status).toBe(401);
  });
});
