import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { mongoose } from '../../src/database.js';
import { AttestationModel } from '../../src/modules/portfolio/attestation.model.js';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack, fixture } from '../helpers/tracks.js';

useTestDatabase();

const MP3 = fixture('short.mp3');
const UNKNOWN_TRACK = '0123456789abcdef01234567';

let app: Express;

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
});

const as = (cookie?: string) => ({
  get: (url: string) => {
    const req = request(app).get(url);
    return cookie ? req.set('Cookie', cookie) : req;
  },
  patch: (url: string, body: object) => {
    const req = request(app).patch(url).set('Origin', TEST_ORIGIN);
    return (cookie ? req.set('Cookie', cookie) : req).send(body);
  },
  delete: (url: string) => {
    const req = request(app).delete(url).set('Origin', TEST_ORIGIN);
    return cookie ? req.set('Cookie', cookie) : req;
  },
});

/** Lit la réponse audio comme des octets bruts. */
function audio(cookie: string | undefined, trackId: string, range?: string) {
  let req = as(cookie).get(`/api/tracks/${trackId}/audio`);
  if (range) req = req.set('Range', range);
  return req.buffer(true).parse((res, done) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  });
}

async function memberIdOf(cookie: string): Promise<string> {
  const res = await request(app).get('/api/sessions/current').set('Cookie', cookie);
  return (res.body as { id: string }).id;
}

/** Deux membres : Ada (propriétaire) et Max (un autre membre). */
async function twoMembers() {
  const ada = await signUp(app);
  const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
  return { ada, max };
}

const storedFiles = () => mongoose.connection.db!.collection('audio.files').countDocuments();

describe('A9 : mes pistes (story 7)', () => {
  it('toutes mes pistes, privées comprises, les plus récentes d’abord, par pages', async () => {
    const { ada, max } = await twoMembers();
    await depositTrack(app, ada, 'Premier');
    await depositTrack(app, ada, 'Deuxième');
    await depositTrack(app, ada, 'Troisième');
    await depositTrack(app, max, 'De Max');

    const first = await as(ada).get('/api/tracks/mine?pageSize=2');
    const second = await as(ada).get('/api/tracks/mine?pageSize=2&page=2');

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
    const titles = (res: request.Response) =>
      (res.body as { items: { title: string }[] }).items.map((t) => t.title);
    expect(titles(first)).toEqual(['Troisième', 'Deuxième']);
    expect(titles(second)).toEqual(['Premier']);
  });

  it('PERF-1 : plus de 50 par page refusé (400) ; un visiteur reçoit 401', async () => {
    const { ada } = await twoMembers();

    expect((await as(ada).get('/api/tracks/mine?pageSize=51')).status).toBe(400);
    expect((await as().get('/api/tracks/mine')).status).toBe(401);
  });
});

describe('A10 et A12 : modifier une piste et sa visibilité (stories 7, 8)', () => {
  it('A10 : titre, rôle et crédits modifiés, visibles aussitôt', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    const res = await as(ada).patch(`/api/tracks/${track.id}`, {
      title: '  Nouveau titre  ',
      role: 'bass-guitar',
      credits: 'Avec Nina',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: 'Nouveau titre',
      role: 'bass-guitar',
      credits: 'Avec Nina',
    });
    expect((await as(ada).get(`/api/tracks/${track.id}`)).body).toMatchObject({
      title: 'Nouveau titre',
    });
  });

  it.each([
    ['corps vide', {}],
    ['titre blanc', { title: '   ' }],
    ['visibilité inconnue', { visibility: 'public' }],
    ['champ inconnu', { ownerId: UNKNOWN_TRACK }],
  ])('refuse : %s (400)', async (_cas, body) => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    expect((await as(ada).patch(`/api/tracks/${track.id}`, body)).status).toBe(400);
  });

  it('A10, A12 : la piste d’un autre, même visible, ne se modifie pas (404)', async () => {
    const { ada, max } = await twoMembers();
    const track = await depositTrack(app, ada);
    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'members' });

    const title = await as(max).patch(`/api/tracks/${track.id}`, { title: 'Volé' });
    const visibility = await as(max).patch(`/api/tracks/${track.id}`, { visibility: 'private' });

    expect(title.status).toBe(404);
    expect(visibility.status).toBe(404);
    expect(await TrackModel.findById(track.id).lean()).toMatchObject({
      title: 'Blues du dimanche',
      visibility: 'members',
    });
  });

  it('A10 : un visiteur reçoit 401 ; sans l’origine de ListenIn, 403', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    expect((await as().patch(`/api/tracks/${track.id}`, { title: 'X' })).status).toBe(401);
    const noOrigin = await request(app)
      .patch(`/api/tracks/${track.id}`)
      .set('Cookie', ada)
      .send({ title: 'X' });
    expect(noOrigin.status).toBe(403);
  });

  it('A12 et invariant 8 : ouverte aux membres, puis repassée en privée, elle disparaît aussitôt', async () => {
    const { ada, max } = await twoMembers();
    const track = await depositTrack(app, ada);
    const adaId = await memberIdOf(ada);

    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'members' });
    expect((await as(max).get(`/api/tracks/${track.id}`)).status).toBe(200);
    expect((await as(max).get(`/api/profiles/${adaId}/tracks`)).body).toMatchObject({ total: 1 });

    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'private' });
    expect((await as(max).get(`/api/tracks/${track.id}`)).status).toBe(404);
    expect((await audio(max, track.id)).status).toBe(404);
    expect((await as(max).get(`/api/profiles/${adaId}/tracks`)).body).toMatchObject({
      items: [],
      total: 0,
    });
  });
});

describe('A11 : supprimer une piste (story 7)', () => {
  it('elle disparaît partout et son fichier est supprimé ; l’attestation est conservée', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    const res = await as(ada).delete(`/api/tracks/${track.id}`);

    expect(res.status).toBe(204);
    expect((await as(ada).get(`/api/tracks/${track.id}`)).status).toBe(404);
    expect((await as(ada).get('/api/tracks/mine')).body).toMatchObject({ total: 0 });
    expect(await storedFiles()).toBe(0);
    expect(await AttestationModel.countDocuments({ trackId: track.id })).toBe(1);
  });

  it('A11 : la piste d’un autre, même visible, ne se supprime pas (404)', async () => {
    const { ada, max } = await twoMembers();
    const track = await depositTrack(app, ada);
    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'members' });

    expect((await as(max).delete(`/api/tracks/${track.id}`)).status).toBe(404);
    expect(await TrackModel.countDocuments()).toBe(1);
    expect(await storedFiles()).toBe(1);
  });

  it('FIA-2 : si le fichier résiste, la piste est quand même retirée et l’échec journalisé', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);
    audioStorage.current = {
      ...gridFsAudioStorage,
      remove: () => Promise.reject(new Error('stockage indisponible')),
    };

    const res = await as(ada).delete(`/api/tracks/${track.id}`);

    expect(res.status).toBe(204);
    expect(await TrackModel.countDocuments()).toBe(0);
    // Le fichier reste, à rattraper : c'est ce que l'échec journalisé signale.
    expect(await storedFiles()).toBe(1);
  });

  it('piste inconnue : 404 ; identifiant mal formé : 400', async () => {
    const { ada } = await twoMembers();

    expect((await as(ada).delete(`/api/tracks/${UNKNOWN_TRACK}`)).status).toBe(404);
    expect((await as(ada).delete('/api/tracks/pas-un-id')).status).toBe(400);
  });
});

describe('A13 et A14 : voir et écouter une piste (story 9)', () => {
  it('A13 : un membre voit et écoute une piste membres d’un autre', async () => {
    const { ada, max } = await twoMembers();
    const track = await depositTrack(app, ada);
    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'members' });

    const seen = await as(max).get(`/api/tracks/${track.id}`);
    const heard = await audio(max, track.id);

    expect(seen.status).toBe(200);
    expect(Object.keys(seen.body as object)).not.toContain('attestation');
    expect(heard.status).toBe(200);
    expect(heard.headers['content-type']).toBe('audio/mpeg');
    expect(heard.headers['accept-ranges']).toBe('bytes');
    expect(heard.headers['cache-control']).toBe('private, no-cache');
    expect(heard.body).toEqual(MP3);
  });

  it('A14 : la piste privée d’un autre reçoit 404, pour la voir comme pour l’écouter', async () => {
    const { ada, max } = await twoMembers();
    const track = await depositTrack(app, ada);

    expect((await as(max).get(`/api/tracks/${track.id}`)).status).toBe(404);
    expect((await audio(max, track.id)).status).toBe(404);
    // Le propriétaire, lui, l'écoute.
    expect((await audio(ada, track.id)).status).toBe(200);
  });

  it('A13, A14 : un visiteur ne voit ni n’écoute aucune piste (401)', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);
    await as(ada).patch(`/api/tracks/${track.id}`, { visibility: 'members' });

    expect((await as().get(`/api/tracks/${track.id}`)).status).toBe(401);
    expect((await audio(undefined, track.id)).status).toBe(401);
  });
});

describe('PERF-3 : écoute sans tout télécharger (requêtes partielles)', () => {
  it.each([
    ['plage fermée', 'bytes=0-99', 0, 99],
    ['plage ouverte', 'bytes=2000-', 2000, MP3.length - 1],
    ['fin du fichier', 'bytes=-160', MP3.length - 160, MP3.length - 1],
  ])('%s : 206 avec Content-Range et les bons octets', async (_cas, range, start, end) => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    const res = await audio(ada, track.id, range);

    expect(res.status).toBe(206);
    expect(res.headers['content-range']).toBe(`bytes ${start}-${end}/${MP3.length}`);
    expect(res.headers['content-length']).toBe(String(end - start + 1));
    expect(res.body).toEqual(MP3.subarray(start, end + 1));
  });

  it('plage hors du fichier : 416 avec la taille', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    const res = await as(ada).get(`/api/tracks/${track.id}/audio`).set('Range', 'bytes=999999-');

    expect(res.status).toBe(416);
    expect(res.headers['content-range']).toBe(`bytes */${MP3.length}`);
    expect(res.body).toMatchObject({ error: { code: 'RangeNotSatisfiable' } });
  });

  it('plage illisible : ignorée, le fichier entier est envoyé (200)', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada);

    const res = await audio(ada, track.id, 'octets=nimporte-quoi');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(MP3);
  });
});

describe('Pistes d’un musicien (story 5)', () => {
  it('F1 : seulement ses pistes membres, sans le nombre de ses pistes privées', async () => {
    const { ada, max } = await twoMembers();
    const shared = await depositTrack(app, ada, 'Partagée');
    await depositTrack(app, ada, 'Privée 1');
    await depositTrack(app, ada, 'Privée 2');
    await as(ada).patch(`/api/tracks/${shared.id}`, { visibility: 'members' });

    const res = await as(max).get(`/api/profiles/${await memberIdOf(ada)}/tracks`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 1, items: [{ title: 'Partagée' }] });
    expect(JSON.stringify(res.body)).not.toContain('Privée');
  });

  it('F1 : même pour lui-même, la liste publique ne montre pas ses pistes privées', async () => {
    const { ada } = await twoMembers();
    await depositTrack(app, ada, 'Privée');

    const res = await as(ada).get(`/api/profiles/${await memberIdOf(ada)}/tracks`);

    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('musicien inconnu : 404 ; identifiant mal formé : 400 ; visiteur : 401', async () => {
    const { ada } = await twoMembers();

    expect((await as(ada).get(`/api/profiles/${UNKNOWN_TRACK}/tracks`)).status).toBe(404);
    expect((await as(ada).get('/api/profiles/pas-un-id/tracks')).status).toBe(400);
    expect((await as().get(`/api/profiles/${await memberIdOf(ada)}/tracks`)).status).toBe(401);
  });
});
