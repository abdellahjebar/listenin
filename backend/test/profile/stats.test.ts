import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack } from '../helpers/tracks.js';

useTestDatabase();

let app: Express;

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
});

const send = (method: 'post' | 'patch' | 'put', cookie: string, url: string, body?: object) =>
  request(app)[method](url).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body);
const idOf = async (cookie: string) =>
  ((await request(app).get('/api/sessions/current').set('Cookie', cookie)).body as { id: string })
    .id;

describe('Profil : date d’arrivée et chiffres', () => {
  it('le profil porte joinedAt', async () => {
    const ada = await signUp(app);
    const res = await request(app).get('/api/profiles/me').set('Cookie', ada);

    expect(Date.parse((res.body as { joinedAt: string }).joinedAt)).toBeLessThanOrEqual(Date.now());
  });

  it('F1 : morceaux membres seulement, publications, j’aime reçus des deux', async () => {
    const ada = await signUp(app);
    const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
    const shared = await depositTrack(app, ada, 'Ouverte');
    await send('patch', ada, `/api/tracks/${shared.id}`, { visibility: 'members' });
    const hidden = await depositTrack(app, ada, 'Privée');
    await send('put', ada, `/api/tracks/${hidden.id}/like`);
    const post = (await send('post', ada, '/api/posts', { body: 'Concert samedi' })).body as {
      id: string;
    };
    await send('put', max, `/api/tracks/${shared.id}/like`);
    await send('put', max, `/api/posts/${post.id}/like`);

    const seenByMax = await request(app)
      .get(`/api/profiles/${await idOf(ada)}/stats`)
      .set('Cookie', max);
    const seenByAda = await request(app)
      .get(`/api/profiles/${await idOf(ada)}/stats`)
      .set('Cookie', ada);

    expect(seenByMax.body).toEqual({ tracks: 1, posts: 1, likesReceived: 2 });
    // Même pour la propriétaire : ce que voient les autres, sans ses pistes privées.
    expect(seenByAda.body).toEqual({ tracks: 1, posts: 1, likesReceived: 2 });
  });

  it('membre inconnu : 404 ; visiteur : 401', async () => {
    const ada = await signUp(app);
    expect(
      (await request(app).get('/api/profiles/0123456789abcdef01234567/stats').set('Cookie', ada))
        .status,
    ).toBe(404);
    expect((await request(app).get(`/api/profiles/${await idOf(ada)}/stats`)).status).toBe(401);
  });
});
