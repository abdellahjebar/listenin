import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { recountCounts } from '../../src/modules/interactions/index.js';
import { CommentModel } from '../../src/modules/interactions/comment.model.js';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack } from '../helpers/tracks.js';

useTestDatabase();

const UNKNOWN = '0123456789abcdef01234567';

let app: Express;

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
});

interface CommentBody {
  id: string;
  body: string;
  author: { memberId: string; name: string };
  canDelete: boolean;
}
interface CommentPageBody {
  items: CommentBody[];
  nextCursor: string | null;
}

const url = (trackId: string) => `/api/tracks/${trackId}/comments`;
const list = (cookie: string | undefined, trackId: string, query = '') => {
  const req = request(app).get(url(trackId) + query);
  return cookie ? req.set('Cookie', cookie) : req;
};
const post = (cookie: string, trackId: string, body: unknown) =>
  request(app).post(url(trackId)).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body);
const remove = (cookie: string, trackId: string, commentId: string) =>
  request(app)
    .delete(`${url(trackId)}/${commentId}`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie);
const commentCount = async (cookie: string, trackId: string) =>
  (
    (await request(app).get(`/api/tracks/${trackId}`).set('Cookie', cookie)).body as {
      commentCount: number;
    }
  ).commentCount;

/** Ada dépose une piste ouverte aux membres ; Max et Zoé sont deux autres membres. */
async function sharedTrack() {
  const ada = await signUp(app);
  const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
  const zoe = await signUp(app, { ...MEMBER, name: 'Zoé Keating', email: 'zoe@example.com' });
  const track = await depositTrack(app, ada);
  await request(app)
    .patch(`/api/tracks/${track.id}`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', ada)
    .send({ visibility: 'members' });
  return { ada, max, zoe, trackId: track.id };
}

describe('Commenter une piste (story 15, ADR 0014)', () => {
  it('A23 : un visiteur ne lit pas les commentaires (401)', async () => {
    const { trackId } = await sharedTrack();
    expect((await list(undefined, trackId)).status).toBe(401);
  });

  it('A24 : un membre commente ; texte nettoyé, auteur nommé, compteur à jour', async () => {
    const { ada, max, zoe, trackId } = await sharedTrack();

    const res = await post(max, trackId, { body: '  Superbe groove !\nOn joue ensemble ?  ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      body: 'Superbe groove !\nOn joue ensemble ?',
      author: { name: 'Max Roach' },
      canDelete: true,
    });
    expect(await commentCount(zoe, trackId)).toBe(1);
    // canDelete : l'auteur et le propriétaire de la piste, personne d'autre (A26).
    const seenBy = async (cookie: string) =>
      ((await list(cookie, trackId)).body as CommentPageBody).items[0]!.canDelete;
    expect(await seenBy(max)).toBe(true);
    expect(await seenBy(ada)).toBe(true);
    expect(await seenBy(zoe)).toBe(false);
  });

  it('les plus récents d’abord, par curseur, sans doublon ; curseur illisible : 400', async () => {
    const { max, trackId } = await sharedTrack();
    for (const body of ['un', 'deux', 'trois']) {
      await post(max, trackId, { body });
    }

    const first = (await list(max, trackId, '?limit=2')).body as CommentPageBody;
    expect(first.items.map((c) => c.body)).toEqual(['trois', 'deux']);
    const rest = (await list(max, trackId, `?limit=2&before=${first.nextCursor}`))
      .body as CommentPageBody;
    expect(rest.items.map((c) => c.body)).toEqual(['un']);
    expect(rest.nextCursor).toBeNull();
    expect((await list(max, trackId, '?before=illisible')).status).toBe(400);
  });

  it('A25 : piste privée d’un autre, 404 ; le propriétaire commente la sienne', async () => {
    const ada = await signUp(app);
    const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
    const track = await depositTrack(app, ada);

    expect((await list(max, track.id)).status).toBe(404);
    expect((await post(max, track.id, { body: 'Bonjour' })).status).toBe(404);
    expect((await post(ada, track.id, { body: 'Note pour moi' })).status).toBe(201);
  });

  it('texte vide, trop long ou champ inconnu : 400 ; piste inconnue : 404', async () => {
    const { max, trackId } = await sharedTrack();

    expect((await post(max, trackId, { body: '   ' })).status).toBe(400);
    expect((await post(max, trackId, { body: 'a'.repeat(1001) })).status).toBe(400);
    expect((await post(max, trackId, { body: 'ok', extra: 1 })).status).toBe(400);
    expect((await post(max, UNKNOWN, { body: 'ok' })).status).toBe(404);
  });

  it('A26 : un autre membre ne supprime pas (404) ; le propriétaire de la piste, oui', async () => {
    const { ada, max, zoe, trackId } = await sharedTrack();
    const { id } = (await post(max, trackId, { body: 'Hors sujet' })).body as CommentBody;

    expect((await remove(zoe, trackId, id)).status).toBe(404);
    expect((await remove(ada, trackId, id)).status).toBe(204);
    expect((await remove(ada, trackId, id)).status).toBe(404);
    expect(await commentCount(ada, trackId)).toBe(0);
  });

  it('A26 : l’auteur supprime le sien ; jamais par une autre piste', async () => {
    const { ada, max, trackId } = await sharedTrack();
    const other = await depositTrack(app, ada, 'Autre morceau');
    const { id } = (await post(max, trackId, { body: 'Merci' })).body as CommentBody;

    expect((await remove(ada, other.id, id)).status).toBe(404);
    expect((await remove(max, trackId, id)).status).toBe(204);
  });

  it('invariant 10 : supprimer une piste supprime ses commentaires', async () => {
    const { ada, max, trackId } = await sharedTrack();
    await post(max, trackId, { body: 'Bravo' });

    await request(app)
      .delete(`/api/tracks/${trackId}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', ada);

    expect(await CommentModel.countDocuments()).toBe(0);
  });

  it('30 commentaires par heure et par membre, puis 429', async () => {
    const { max, zoe, trackId } = await sharedTrack();
    for (let i = 0; i < 30; i++) {
      expect((await post(max, trackId, { body: `n° ${i}` })).status).toBe(201);
    }

    expect((await post(max, trackId, { body: 'de trop' })).status).toBe(429);
    expect((await post(zoe, trackId, { body: 'moi, ça va' })).status).toBe(201);
  });

  it('recomptage : un compteur de commentaires faux reprend le nombre réel', async () => {
    const { max, trackId } = await sharedTrack();
    await post(max, trackId, { body: 'Un' });
    await TrackModel.updateOne({ _id: trackId }, { $set: { commentCount: 9 } });

    expect(await recountCounts()).toEqual({ likes: 0, comments: 1 });
    expect(await commentCount(max, trackId)).toBe(1);
  });
});
