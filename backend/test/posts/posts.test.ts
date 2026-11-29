import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { CommentModel } from '../../src/modules/interactions/comment.model.js';
import { LikeModel } from '../../src/modules/interactions/like.model.js';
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

interface PostBody {
  id: string;
  memberId: string;
  body: string;
  editedAt: string | null;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
}
type FeedItem =
  | { kind: 'track'; track: { title: string } }
  | { kind: 'post'; post: PostBody; musician: { name: string } };

const send = (
  method: 'post' | 'patch' | 'put' | 'delete',
  cookie: string,
  url: string,
  body?: object,
) => request(app)[method](url).set('Origin', TEST_ORIGIN).set('Cookie', cookie).send(body);
const get = (cookie: string, url: string) => request(app).get(url).set('Cookie', cookie);
const publish = async (cookie: string, body = 'Je cherche un batteur pour du jazz à Nice') =>
  (await send('post', cookie, '/api/posts', { body })).body as PostBody;

async function trio() {
  const ada = await signUp(app);
  const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
  const zoe = await signUp(app, { ...MEMBER, name: 'Zoé Keating', email: 'zoe@example.com' });
  return { ada, max, zoe };
}

describe('Publier un texte (story 17, ADR 0016)', () => {
  it('A35 : un membre publie ; texte nettoyé, ni modifiée ni aimée ; un visiteur reçoit 401', async () => {
    const { ada } = await trio();

    const res = await send('post', ada, '/api/posts', { body: '  Concert samedi au Volume !  ' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      body: 'Concert samedi au Volume !',
      editedAt: null,
      likeCount: 0,
      likedByMe: false,
      commentCount: 0,
    });
    const anonymous = await request(app)
      .post('/api/posts')
      .set('Origin', TEST_ORIGIN)
      .send({ body: 'x' });
    expect(anonymous.status).toBe(401);
  });

  it('texte vide ou trop long : 400', async () => {
    const { ada } = await trio();
    expect((await send('post', ada, '/api/posts', { body: '   ' })).status).toBe(400);
    expect((await send('post', ada, '/api/posts', { body: 'a'.repeat(1001) })).status).toBe(400);
  });

  it('A36 et A37 : tout membre la lit ; seul son auteur la modifie (« modifiée ») ou la supprime', async () => {
    const { ada, max } = await trio();
    const post = await publish(ada);

    expect((await get(max, `/api/posts/${post.id}`)).status).toBe(200);
    expect((await send('patch', max, `/api/posts/${post.id}`, { body: 'Piraté' })).status).toBe(
      404,
    );
    expect((await send('delete', max, `/api/posts/${post.id}`)).status).toBe(404);

    const edited = await send('patch', ada, `/api/posts/${post.id}`, { body: 'Batteur trouvé !' });
    expect(edited.body).toMatchObject({ body: 'Batteur trouvé !' });
    expect((edited.body as PostBody).editedAt).not.toBeNull();

    expect((await send('delete', ada, `/api/posts/${post.id}`)).status).toBe(204);
    expect((await get(max, `/api/posts/${post.id}`)).status).toBe(404);
  });

  it('les publications d’un membre, les plus récentes d’abord, par curseur ; inconnu : 404', async () => {
    const { ada, max } = await trio();
    for (const body of ['un', 'deux', 'trois']) await publish(ada, body);
    const adaId = ((await get(ada, '/api/sessions/current')).body as { id: string }).id;

    const first = (await get(max, `/api/profiles/${adaId}/posts?limit=2`)).body as {
      items: PostBody[];
      nextCursor: string;
    };
    const rest = (await get(max, `/api/profiles/${adaId}/posts?limit=2&before=${first.nextCursor}`))
      .body as { items: PostBody[]; nextCursor: null };

    expect(first.items.map((p) => p.body)).toEqual(['trois', 'deux']);
    expect(rest.items.map((p) => p.body)).toEqual(['un']);
    expect(rest.nextCursor).toBeNull();
    expect((await get(max, '/api/profiles/0123456789abcdef01234567/posts')).status).toBe(404);
  });

  it('A38 : aimer et commenter une publication ; son auteur supprime les commentaires, pas un tiers', async () => {
    const { ada, max, zoe } = await trio();
    const post = await publish(ada);

    expect((await send('put', max, `/api/posts/${post.id}/like`)).status).toBe(204);
    expect((await get(max, `/api/posts/${post.id}`)).body).toMatchObject({
      likeCount: 1,
      likedByMe: true,
    });
    const comment = await send('post', max, `/api/posts/${post.id}/comments`, {
      body: 'Partant !',
    });
    expect(comment.status).toBe(201);
    expect(comment.body).toMatchObject({ target: { type: 'post', id: post.id } });
    const commentId = (comment.body as { id: string }).id;

    expect((await send('delete', zoe, `/api/posts/${post.id}/comments/${commentId}`)).status).toBe(
      404,
    );
    expect((await send('delete', ada, `/api/posts/${post.id}/comments/${commentId}`)).status).toBe(
      204,
    );
    expect((await get(max, `/api/posts/${post.id}`)).body).toMatchObject({ commentCount: 0 });
    expect((await send('put', max, '/api/posts/0123456789abcdef01234567/like')).status).toBe(404);
  });

  it('invariant 15 : supprimer une publication supprime ses likes et commentaires', async () => {
    const { ada, max } = await trio();
    const post = await publish(ada);
    await send('put', max, `/api/posts/${post.id}/like`);
    await send('post', max, `/api/posts/${post.id}/comments`, { body: 'Bravo' });

    await send('delete', ada, `/api/posts/${post.id}`);

    expect(await LikeModel.countDocuments()).toBe(0);
    expect(await CommentModel.countDocuments()).toBe(0);
  });

  it('10 publications par jour et par membre, puis 429', async () => {
    const { ada, max } = await trio();
    for (let i = 0; i < 10; i++) {
      expect((await send('post', ada, '/api/posts', { body: `n° ${i}` })).status).toBe(201);
    }
    expect((await send('post', ada, '/api/posts', { body: 'de trop' })).status).toBe(429);
    expect((await send('post', max, '/api/posts', { body: 'moi, ça va' })).status).toBe(201);
  });
});

describe('Découvrir en fil mixte (ADR 0016)', () => {
  const feed = async (cookie: string, query = '') =>
    (await get(cookie, `/api/tracks/discover${query}`)).body as {
      items: FeedItem[];
      nextCursor: string | null;
    };
  const labels = (items: FeedItem[]) =>
    items.map((item) =>
      item.kind === 'track' ? `piste ${item.track.title}` : `texte ${item.post.body}`,
    );

  async function mixed() {
    const { ada, max } = await trio();
    const share = async (title: string) => {
      const track = await depositTrack(app, ada, title);
      await send('patch', ada, `/api/tracks/${track.id}`, { visibility: 'members' });
    };
    await share('A');
    await publish(max, 'B');
    await share('C');
    await publish(ada, 'D');
    return { ada, max };
  }

  it('pistes et publications mêlées, les plus récentes d’abord, avec leur musicien', async () => {
    const { max } = await mixed();

    const { items } = await feed(max);

    expect(labels(items)).toEqual(['texte D', 'piste C', 'texte B', 'piste A']);
    expect(items[2]).toMatchObject({ kind: 'post', musician: { name: 'Max Roach' } });
  });

  it('par portions, sans doublon ni élément sauté, quel que soit le genre', async () => {
    const { max } = await mixed();

    const first = await feed(max, '?limit=3');
    const rest = await feed(max, `?limit=3&before=${first.nextCursor}`);

    expect(labels(first.items)).toEqual(['texte D', 'piste C', 'texte B']);
    expect(labels(rest.items)).toEqual(['piste A']);
    expect(rest.nextCursor).toBeNull();
  });
});
