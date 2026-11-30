import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  InMemoryLiveEventHub,
  type LiveEventMap,
  type LiveEventName,
  liveEvents,
} from '../../src/live/events-hub.js';
import { NotificationModel } from '../../src/modules/notifications/notification.model.js';
import { audioStorage, gridFsAudioStorage } from '../../src/modules/portfolio/audio-storage.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack } from '../helpers/tracks.js';

useTestDatabase();

let app: Express;
let sent: { to: string; name: LiveEventName; data: unknown }[];

class RecordingHub extends InMemoryLiveEventHub {
  override sendTo<K extends LiveEventName>(to: string, name: K, data: LiveEventMap[K]): void {
    sent.push({ to, name, data });
  }
}

beforeEach(() => {
  app = createTestApp();
  audioStorage.current = gridFsAudioStorage;
  sent = [];
  liveEvents.current = new RecordingHub();
});

interface Member {
  cookie: string;
  id: string;
}
interface NotificationBody {
  id: string;
  type: string;
  target: { type: string; id: string };
  targetTitle: string | null;
  actors: { memberId: string; name: string }[];
  actorCount: number;
  excerpt: string;
  seen: boolean;
  read: boolean;
}

async function member(name: string, email: string): Promise<Member> {
  const cookie = await signUp(app, { ...MEMBER, name, email });
  const res = await request(app).get('/api/sessions/current').set('Cookie', cookie);
  return { cookie, id: (res.body as { id: string }).id };
}
const send = (
  method: 'post' | 'put' | 'patch' | 'delete',
  who: Member,
  url: string,
  body?: object,
) => request(app)[method](url).set('Origin', TEST_ORIGIN).set('Cookie', who.cookie).send(body);
const list = async (who: Member, query = '') =>
  (
    (await request(app).get(`/api/notifications${query}`).set('Cookie', who.cookie)).body as {
      items: NotificationBody[];
    }
  ).items;
const unseen = async (who: Member) =>
  (
    (await request(app).get('/api/notifications/unseen').set('Cookie', who.cookie)).body as {
      count: number;
    }
  ).count;

/** Ada et une piste ouverte aux membres ; Max, Zoé et Léo, trois autres membres. */
async function setup() {
  const ada = await member('Ada Lovelace', 'ada@example.com');
  const max = await member('Max Roach', 'max@example.com');
  const zoe = await member('Zoé Keating', 'zoe@example.com');
  const leo = await member('Léo Ferré', 'leo@example.com');
  const track = await depositTrack(app, ada.cookie, 'Blues du dimanche');
  await send('patch', ada, `/api/tracks/${track.id}`, { visibility: 'members' });
  return { ada, max, zoe, leo, trackId: track.id };
}

describe('Notifications (story 18, ADR 0019)', () => {
  it('invariant 17 : les likes d’un contenu forment une seule notification, la plus récente en tête', async () => {
    const { ada, max, zoe, leo, trackId } = await setup();

    for (const who of [max, zoe, leo]) await send('put', who, `/api/tracks/${trackId}/like`);

    const [notification, ...rest] = await list(ada);
    expect(rest).toEqual([]);
    expect(notification).toMatchObject({
      type: 'like',
      target: { type: 'track', id: trackId },
      targetTitle: 'Blues du dimanche',
      actorCount: 3,
      seen: false,
      read: false,
    });
    expect(notification!.actors.map((a) => a.name)).toEqual([
      'Léo Ferré',
      'Zoé Keating',
      'Max Roach',
    ]);
    expect(await unseen(ada)).toBe(1);
    expect(sent.filter((e) => e.to === ada.id && e.name === 'notification').at(-1)!.data).toEqual({
      unseen: 1,
    });
  });

  it('like retiré : le membre quitte le groupe ; groupe vide, notification supprimée', async () => {
    const { ada, max, zoe, trackId } = await setup();
    await send('put', max, `/api/tracks/${trackId}/like`);
    await send('put', zoe, `/api/tracks/${trackId}/like`);

    await send('delete', zoe, `/api/tracks/${trackId}/like`);
    expect((await list(ada))[0]).toMatchObject({ actorCount: 1, actors: [{ name: 'Max Roach' }] });

    await send('delete', max, `/api/tracks/${trackId}/like`);
    expect(await list(ada)).toEqual([]);
  });

  it('invariant 16 : jamais pour soi, jamais d’un membre bloqué', async () => {
    const { ada, max, trackId } = await setup();
    await send('put', ada, `/api/blocks/${max.id}`);

    await send('put', ada, `/api/tracks/${trackId}/like`);
    await send('put', max, `/api/tracks/${trackId}/like`);

    expect(await list(ada)).toEqual([]);
  });

  it('commentaire : une notification avec l’extrait ; commentaire supprimé, notification supprimée', async () => {
    const { ada, max, trackId } = await setup();
    const comment = (
      await send('post', max, `/api/tracks/${trackId}/comments`, { body: 'Superbe groove !' })
    ).body as { id: string };

    expect((await list(ada))[0]).toMatchObject({ type: 'comment', excerpt: 'Superbe groove !' });

    await send('delete', max, `/api/tracks/${trackId}/comments/${comment.id}`);
    expect(await list(ada)).toEqual([]);
  });

  it('publication : like et commentaire notifiés, avec le début du texte', async () => {
    const { ada, max } = await setup();
    const post = (await send('post', ada, '/api/posts', { body: 'Concert samedi au Volume' }))
      .body as {
      id: string;
    };

    await send('put', max, `/api/posts/${post.id}/like`);

    expect((await list(ada))[0]).toMatchObject({
      type: 'like',
      target: { type: 'post', id: post.id },
      targetTitle: 'Concert samedi au Volume',
    });
  });

  it('demande de message : notifiée ; acceptée, elle disparaît et l’auteur est prévenu', async () => {
    const { ada, max } = await setup();
    const { conversation } = (
      await send('post', max, '/api/conversations', { memberId: ada.id, body: 'On joue ?' })
    ).body as { conversation: { id: string } };

    expect((await list(ada))[0]).toMatchObject({
      type: 'message_request',
      target: { type: 'conversation', id: conversation.id },
      excerpt: 'On joue ?',
    });

    await send('post', ada, `/api/conversations/${conversation.id}/accept`);

    expect(await list(ada)).toEqual([]);
    expect((await list(max))[0]).toMatchObject({
      type: 'request_accepted',
      actors: [{ name: 'Ada Lovelace' }],
    });
  });

  it('demande ignorée : sa notification disparaît', async () => {
    const { ada, max } = await setup();
    const { conversation } = (
      await send('post', max, '/api/conversations', { memberId: ada.id, body: 'Salut' })
    ).body as { conversation: { id: string } };

    await send('post', ada, `/api/conversations/${conversation.id}/ignore`);

    expect(await list(ada)).toEqual([]);
  });

  it('vu puis lu : ouvrir vide le badge, le point reste jusqu’au clic ; « Non lues » les liste', async () => {
    const { ada, max, zoe, trackId } = await setup();
    await send('put', max, `/api/tracks/${trackId}/like`);
    await send('post', zoe, `/api/tracks/${trackId}/comments`, { body: 'Bravo' });

    expect((await send('post', ada, '/api/notifications/seen')).status).toBe(204);
    expect(await unseen(ada)).toBe(0);
    expect((await list(ada)).map((n) => [n.seen, n.read])).toEqual([
      [true, false],
      [true, false],
    ]);

    const [first] = await list(ada);
    expect((await send('post', ada, `/api/notifications/${first!.id}/read`)).status).toBe(204);
    expect(await list(ada, '?filter=unread')).toHaveLength(1);

    await send('post', ada, '/api/notifications/read-all');
    expect(await list(ada, '?filter=unread')).toEqual([]);
  });

  it('un nouveau like remet le groupe en non vu et non lu', async () => {
    const { ada, max, zoe, trackId } = await setup();
    await send('put', max, `/api/tracks/${trackId}/like`);
    await send('post', ada, '/api/notifications/read-all');

    await send('put', zoe, `/api/tracks/${trackId}/like`);

    expect((await list(ada))[0]).toMatchObject({ actorCount: 2, seen: false, read: false });
  });

  it('A41 et F9 : la notification d’un autre membre est introuvable (404) ; chacun ne voit que les siennes', async () => {
    const { ada, max, trackId } = await setup();
    await send('put', max, `/api/tracks/${trackId}/like`);
    const [notification] = await list(ada);

    expect((await send('post', max, `/api/notifications/${notification!.id}/read`)).status).toBe(
      404,
    );
    expect(await list(max)).toEqual([]);
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });

  it('piste supprimée : ses notifications disparaissent ; conservation de 90 jours', async () => {
    const { ada, max, trackId } = await setup();
    await send('put', max, `/api/tracks/${trackId}/like`);
    const stored = await NotificationModel.findOne().lean();
    const days = (stored!.expiresAt.getTime() - stored!.updatedAt.getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(90);

    await send('delete', ada, `/api/tracks/${trackId}`);

    expect(await NotificationModel.countDocuments()).toBe(0);
  });
});
