import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { recountCounts } from '../../src/modules/interactions/index.js';
import { LikeModel } from '../../src/modules/interactions/like.model.js';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack } from '../helpers/tracks.js';

useTestDatabase();

const UNKNOWN_TRACK = '0123456789abcdef01234567';

let app: Express;

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
});

interface TrackLikes {
  likeCount: number;
  likedByMe: boolean;
}

const like = (cookie: string | undefined, trackId: string) => {
  const req = request(app).put(`/api/tracks/${trackId}/like`).set('Origin', TEST_ORIGIN);
  return cookie ? req.set('Cookie', cookie) : req;
};
const unlike = (cookie: string, trackId: string) =>
  request(app)
    .delete(`/api/tracks/${trackId}/like`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie);
const seen = async (cookie: string, trackId: string): Promise<TrackLikes> => {
  const res = await request(app).get(`/api/tracks/${trackId}`).set('Cookie', cookie);
  return res.body as TrackLikes;
};
const setVisibility = (cookie: string, trackId: string, visibility: 'private' | 'members') =>
  request(app)
    .patch(`/api/tracks/${trackId}`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send({ visibility });

/** Ada dépose une piste ouverte aux membres ; Max est un autre membre. */
async function sharedTrack() {
  const ada = await signUp(app);
  const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
  const track = await depositTrack(app, ada);
  await setVisibility(ada, track.id, 'members');
  return { ada, max, trackId: track.id };
}

describe('Aimer une piste (story 14, ADR 0014)', () => {
  it('A21 : un visiteur ne peut pas aimer (401)', async () => {
    const { trackId } = await sharedTrack();
    expect((await like(undefined, trackId)).status).toBe(401);
  });

  it('A21 : un membre aime une piste membres ; compteur et likedByMe propres à chacun (F6)', async () => {
    const { ada, max, trackId } = await sharedTrack();

    expect((await like(max, trackId)).status).toBe(204);

    expect(await seen(max, trackId)).toMatchObject({ likeCount: 1, likedByMe: true });
    expect(await seen(ada, trackId)).toMatchObject({ likeCount: 1, likedByMe: false });
  });

  it('invariant 9 : aimer deux fois, même en même temps, ne compte qu’une fois', async () => {
    const { max, trackId } = await sharedTrack();

    const responses = await Promise.all(Array.from({ length: 5 }, () => like(max, trackId)));

    expect(responses.map((res) => res.status)).toEqual([204, 204, 204, 204, 204]);
    expect(await seen(max, trackId)).toMatchObject({ likeCount: 1, likedByMe: true });
    expect(await LikeModel.countDocuments()).toBe(1);
  });

  it('retirer son like : le compteur baisse une fois, sans effet ensuite', async () => {
    const { max, trackId } = await sharedTrack();
    await like(max, trackId);

    expect((await unlike(max, trackId)).status).toBe(204);
    expect((await unlike(max, trackId)).status).toBe(204);

    expect(await seen(max, trackId)).toMatchObject({ likeCount: 0, likedByMe: false });
  });

  it('A22 : la piste privée d’un autre reçoit 404 ; le propriétaire peut aimer la sienne', async () => {
    const ada = await signUp(app);
    const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
    const track = await depositTrack(app, ada);

    expect((await like(max, track.id)).status).toBe(404);
    expect((await unlike(max, track.id)).status).toBe(404);
    expect((await like(ada, track.id)).status).toBe(204);
    expect(await seen(ada, track.id)).toMatchObject({ likeCount: 1, likedByMe: true });
  });

  it('piste inconnue : 404 ; identifiant illisible : 400 ; origine étrangère : 403', async () => {
    const { max, trackId } = await sharedTrack();

    expect((await like(max, UNKNOWN_TRACK)).status).toBe(404);
    expect((await like(max, 'pas-un-identifiant')).status).toBe(400);
    const foreign = await request(app)
      .put(`/api/tracks/${trackId}/like`)
      .set('Origin', 'https://ailleurs.example')
      .set('Cookie', max);
    expect(foreign.status).toBe(403);
  });

  it('les listes portent le compteur et likedByMe : Découvrir, recherche, profil, mes pistes', async () => {
    const { ada, max, trackId } = await sharedTrack();
    await like(max, trackId);
    const adaId = (
      (await request(app).get('/api/sessions/current').set('Cookie', ada)).body as {
        id: string;
      }
    ).id;

    const lists = await Promise.all([
      request(app).get('/api/tracks/discover').set('Cookie', max),
      request(app).get('/api/tracks/search?q=blues').set('Cookie', max),
      request(app).get(`/api/profiles/${adaId}/tracks`).set('Cookie', max),
    ]);
    for (const res of lists) {
      const [item] = (res.body as { items: ({ track: TrackLikes } | TrackLikes)[] }).items;
      const track = item && 'track' in item ? item.track : item;
      expect(track).toMatchObject({ likeCount: 1, likedByMe: true });
    }
    const mine = await request(app).get('/api/tracks/mine').set('Cookie', ada);
    expect((mine.body as { items: TrackLikes[] }).items[0]).toMatchObject({
      likeCount: 1,
      likedByMe: false,
    });
  });

  it('une piste repassée en privée garde ses likes, qui reviennent à sa réouverture', async () => {
    const { ada, max, trackId } = await sharedTrack();
    await like(max, trackId);

    await setVisibility(ada, trackId, 'private');
    expect((await request(app).get(`/api/tracks/${trackId}`).set('Cookie', max)).status).toBe(404);
    await setVisibility(ada, trackId, 'members');

    expect(await seen(max, trackId)).toMatchObject({ likeCount: 1, likedByMe: true });
  });

  it('invariant 10 : supprimer une piste supprime ses likes', async () => {
    const { ada, max, trackId } = await sharedTrack();
    await like(max, trackId);

    await request(app)
      .delete(`/api/tracks/${trackId}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', ada);

    expect(await LikeModel.countDocuments()).toBe(0);
  });

  it('recomptage : un compteur faux reprend le nombre réel de likes', async () => {
    const { ada, max, trackId } = await sharedTrack();
    await like(max, trackId);
    await like(ada, trackId);
    await TrackModel.updateOne({ _id: trackId }, { $set: { likeCount: 7 } });

    expect(await recountCounts()).toEqual({ likes: 1, comments: 0 });
    expect(await recountCounts()).toEqual({ likes: 0, comments: 0 });
    expect(await seen(max, trackId)).toMatchObject({ likeCount: 2 });
  });

  it('le compteur ne descend jamais sous zéro', async () => {
    const { max, trackId } = await sharedTrack();
    await like(max, trackId);
    await TrackModel.updateOne({ _id: trackId }, { $set: { likeCount: 0 } });

    await unlike(max, trackId);

    expect(await seen(max, trackId)).toMatchObject({ likeCount: 0 });
  });
});
