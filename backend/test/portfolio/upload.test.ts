import { readFileSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mongoose } from '../../src/database.js';
import { AttestationModel } from '../../src/modules/portfolio/attestation.model.js';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';

useTestDatabase();

const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/audio/${name}`, import.meta.url));
const MP3 = fixture('short.mp3');
/** Trames MP3 répétées : un morceau valide de 2,16 s × n. */
const longMp3 = (times: number) => Buffer.concat(Array<Buffer>(times).fill(MP3));
const PEAKS = Array.from(
  { length: 1000 },
  (_, i) => Math.round(Math.abs(Math.sin(i / 20)) * 100) / 100,
);

const FIELDS = {
  title: 'Blues du dimanche',
  role: 'electric-guitar',
  credits: 'Basse : Nina ; batterie : Max.',
  attestation: 'true',
};

let app: Express;

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
  vi.restoreAllMocks();
});

interface Upload {
  cookie?: string;
  fields?: Record<string, string>;
  file?: { content: Buffer; name: string } | null;
  origin?: string | null;
}

function upload({
  cookie,
  fields = FIELDS,
  file = { content: MP3, name: 'morceau.mp3' },
  origin = TEST_ORIGIN,
}: Upload) {
  let req = request(app).post('/api/tracks');
  if (origin) req = req.set('Origin', origin);
  if (cookie) req = req.set('Cookie', cookie);
  for (const [name, value] of Object.entries(fields)) req = req.field(name, value);
  if (file) req = req.attach('file', file.content, file.name);
  return req;
}

const storedFiles = () => mongoose.connection.db!.collection('audio.files').countDocuments();

/** Rien de conservé : ni piste, ni attestation, ni fichier (FIA-1). */
async function expectNothingStored(): Promise<void> {
  expect(await TrackModel.countDocuments()).toBe(0);
  expect(await AttestationModel.countDocuments()).toBe(0);
  expect(await storedFiles()).toBe(0);
}

const targetsOf = (res: request.Response) =>
  (res.body as { error: { details?: { target: string }[] } }).error.details?.map((d) => d.target);

describe('A8 : déposer une piste (story 6)', () => {
  it('MP3 : piste créée privée, durée lue par le serveur, attestation enregistrée', async () => {
    const cookie = await signUp(app);

    const res = await upload({ cookie });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: FIELDS.title,
      role: 'electric-guitar',
      credits: FIELDS.credits,
      visibility: 'private',
      durationSeconds: 2.16,
      peaks: null,
    });
    expect(res.headers['location']).toBe(`/api/tracks/${(res.body as { id: string }).id}`);
    // F3 : jamais l'attestation dans une réponse.
    expect(Object.keys(res.body as object)).not.toContain('attestation');

    const attestation = await AttestationModel.findOne().lean();
    expect(attestation).toMatchObject({ trackTitle: FIELDS.title });
    expect(attestation?.trackId.toString()).toBe((res.body as { id: string }).id);
    expect(attestation?.attestedAt).toBeInstanceOf(Date);
    expect(await storedFiles()).toBe(1);
  });

  it('AAC (.m4a) avec la forme d’onde : pics renvoyés tels quels', async () => {
    const cookie = await signUp(app);

    const res = await upload({
      cookie,
      fields: { ...FIELDS, peaks: JSON.stringify(PEAKS) },
      file: { content: fixture('short.m4a'), name: 'morceau.m4a' },
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ durationSeconds: 2.13, peaks: PEAKS });
    const track = await TrackModel.findOne().lean();
    expect(track?.audio.contentType).toBe('audio/mp4');
  });

  it('A8 : un visiteur ne peut pas déposer (401), rien n’est conservé', async () => {
    const res = await upload({});

    expect(res.status).toBe(401);
    await expectNothingStored();
  });

  it('SEC-10 : dépôt sans l’origine de ListenIn (403)', async () => {
    const cookie = await signUp(app);

    expect((await upload({ cookie, origin: null })).status).toBe(403);
    await expectNothingStored();
  });

  it('attestation non cochée : refusé (400 sur attestation), rien n’est conservé', async () => {
    const cookie = await signUp(app);
    const sansAttestation: Record<string, string> = { ...FIELDS };
    delete sansAttestation['attestation'];

    const res = await upload({ cookie, fields: sansAttestation });

    expect(res.status).toBe(400);
    expect(targetsOf(res)).toContain('attestation');
    await expectNothingStored();
  });

  it.each([
    ['titre vide', { title: '   ' }, 'title'],
    ['titre de 121 caractères', { title: 'a'.repeat(121) }, 'title'],
    ['rôle inconnu', { role: 'kazoo' }, 'role'],
    ['crédits de 501 caractères', { credits: 'a'.repeat(501) }, 'credits'],
    ['attestation autre que true', { attestation: 'oui' }, 'attestation'],
    ['pics illisibles', { peaks: '[pas du json' }, 'peaks'],
    ['pics en nombre faux', { peaks: JSON.stringify([0.5, 0.2]) }, 'peaks'],
    ['pics hors de 0 à 1', { peaks: JSON.stringify(PEAKS.map(() => 2)) }, 'peaks'],
    ['champ inconnu', { couleur: 'bleu' }, 'couleur'],
  ])('refuse : %s (400 sur le champ concerné, rien de conservé)', async (_cas, change, target) => {
    const cookie = await signUp(app);

    const res = await upload({ cookie, fields: { ...FIELDS, ...change } });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'ValidationError' } });
    expect(targetsOf(res)).toContain(target);
    await expectNothingStored();
  });

  it('fichier manquant : 400 sur file', async () => {
    const cookie = await signUp(app);

    const res = await upload({ cookie, file: null });

    expect(res.status).toBe(400);
    expect(targetsOf(res)).toContain('file');
    await expectNothingStored();
  });

  it('corps JSON au lieu de multipart : 415', async () => {
    const cookie = await signUp(app);

    const res = await request(app)
      .post('/api/tracks')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie)
      .send(FIELDS);

    expect(res.status).toBe(415);
  });
});

describe('SEC-6 : le fichier est vérifié par son contenu (ADR 0012)', () => {
  it.each([
    ['WAV', 'short.wav', 'morceau.wav'],
    ['ALAC dans un .m4a', 'short-alac.m4a', 'morceau.m4a'],
    ['texte renommé en .mp3', 'not-audio.mp3', 'morceau.mp3'],
    ['WAV renommé en .mp3', 'short.wav', 'morceau.mp3'],
  ])('refuse : %s (400 UnsupportedAudioFormat, rien de conservé)', async (_cas, name, as) => {
    const cookie = await signUp(app);

    const res = await upload({ cookie, file: { content: fixture(name), name: as } });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'UnsupportedAudioFormat' } });
    await expectNothingStored();
  });

  it('plus de 15 minutes : 400 AudioTooLong, rien de conservé', async () => {
    const cookie = await signUp(app);

    const res = await upload({ cookie, file: { content: longMp3(500), name: 'long.mp3' } });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'AudioTooLong' } });
    await expectNothingStored();
  });

  it('plus de 50 Mo : 413 AudioTooLarge, rien de conservé', async () => {
    const cookie = await signUp(app);
    const tooLarge = longMp3(Math.ceil((50 * 1024 * 1024) / MP3.length) + 1);

    const res = await upload({ cookie, file: { content: tooLarge, name: 'gros.mp3' } });

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({ error: { code: 'AudioTooLarge' } });
    await expectNothingStored();
  }, 30_000);

  it('au plus 20 dépôts par jour et par membre (429)', async () => {
    const cookie = await signUp(app);
    const other = await signUp(app, { ...MEMBER, email: 'autre@example.com' });

    for (let i = 0; i < 20; i++) {
      expect((await upload({ cookie })).status).toBe(201);
    }

    expect((await upload({ cookie })).status).toBe(429);
    // Le compteur est propre au membre : un autre peut toujours déposer.
    expect((await upload({ cookie: other })).status).toBe(201);
  }, 60_000);
});

describe('FIA-1 : dépôt tout ou rien', () => {
  it('panne du stockage : 500, aucune piste', async () => {
    const cookie = await signUp(app);
    audioStorage.current = {
      ...gridFsAudioStorage,
      save: () => Promise.reject(new Error('stockage indisponible')),
    };

    const res = await upload({ cookie });

    expect(res.status).toBe(500);
    await expectNothingStored();
  });

  it('échec de l’enregistrement de la piste : le fichier est supprimé', async () => {
    const cookie = await signUp(app);
    vi.spyOn(TrackModel, 'create').mockRejectedValueOnce(new Error('base indisponible'));

    const res = await upload({ cookie });

    expect(res.status).toBe(500);
    await expectNothingStored();
  });

  it('échec de l’attestation : ni piste ni fichier', async () => {
    const cookie = await signUp(app);
    vi.spyOn(AttestationModel, 'create').mockRejectedValueOnce(new Error('base indisponible'));

    const res = await upload({ cookie });

    expect(res.status).toBe(500);
    await expectNothingStored();
  });
});
