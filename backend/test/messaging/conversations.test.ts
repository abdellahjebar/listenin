import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  InMemoryLiveEventHub,
  type LiveEventMap,
  type LiveEventName,
  liveEvents,
} from '../../src/live/events-hub.js';
import { ConversationModel } from '../../src/modules/messaging/conversation.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';

useTestDatabase();

let app: Express;
let sent: { to: string; name: LiveEventName; data: unknown }[];

/** Le diffuseur enregistre ce qu'il envoie, pour vérifier les événements sans flux ouvert. */
class RecordingHub extends InMemoryLiveEventHub {
  override sendTo<K extends LiveEventName>(to: string, name: K, data: LiveEventMap[K]): void {
    sent.push({ to, name, data });
  }
}

beforeEach(() => {
  app = createTestApp();
  sent = [];
  liveEvents.current = new RecordingHub();
});

interface Member {
  cookie: string;
  id: string;
}
interface ConversationBody {
  id: string;
  status: 'request' | 'accepted';
  initiatedByMe: boolean;
  ignoredByMe: boolean;
  blockedByMe: boolean;
  unread: boolean;
  other: { memberId: string; name: string };
  lastMessage: { body: string; fromMe: boolean };
}
interface StartBody {
  conversation: ConversationBody;
  message: { body: string; fromMe: boolean };
}

async function member(name: string, email: string): Promise<Member> {
  const cookie = await signUp(app, { ...MEMBER, name, email });
  const res = await request(app).get('/api/sessions/current').set('Cookie', cookie);
  return { cookie, id: (res.body as { id: string }).id };
}
const trio = async () => ({
  ada: await member('Ada Lovelace', 'ada@example.com'),
  max: await member('Max Roach', 'max@example.com'),
  zoe: await member('Zoé Keating', 'zoe@example.com'),
});

const get = (who: Member, url: string) => request(app).get(url).set('Cookie', who.cookie);
const post = (who: Member, url: string, body?: object) =>
  request(app).post(url).set('Origin', TEST_ORIGIN).set('Cookie', who.cookie).send(body);
const write = (from: Member, to: Member, body = 'Salut, on joue ensemble ?') =>
  post(from, '/api/conversations', { memberId: to.id, body });
const reply = (who: Member, conversationId: string, body = 'Avec plaisir') =>
  post(who, `/api/conversations/${conversationId}/messages`, { body });
const box = async (who: Member, name: 'inbox' | 'requests' | 'ignored') =>
  ((await get(who, `/api/conversations?box=${name}`)).body as { items: ConversationBody[] }).items;

describe('Écrire à un membre (story 16, ADR 0015)', () => {
  it('A27 : le premier message ouvre une demande ; chacun la voit dans la bonne boîte', async () => {
    const { ada, max } = await trio();

    const res = await write(max, ada);

    expect(res.status).toBe(201);
    const { conversation, message } = res.body as StartBody;
    expect(conversation).toMatchObject({
      status: 'request',
      initiatedByMe: true,
      other: { memberId: ada.id, name: 'Ada Lovelace' },
    });
    expect(message).toMatchObject({ body: 'Salut, on joue ensemble ?', fromMe: true });
    expect((await box(ada, 'requests')).map((c) => c.id)).toEqual([conversation.id]);
    expect((await box(ada, 'requests'))[0]).toMatchObject({ unread: true, initiatedByMe: false });
    expect(await box(ada, 'inbox')).toEqual([]);
    expect((await box(max, 'inbox')).map((c) => c.id)).toEqual([conversation.id]);
  });

  it('F7 : la destinataire reçoit la demande et le message, l’auteur son message, vu de son côté', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;

    expect(
      sent.filter((e) => e.to === ada.id && e.name !== 'notification').map((e) => e.name),
    ).toEqual(['conversation', 'message']);
    expect(sent.find((e) => e.to === ada.id && e.name === 'message')!.data).toMatchObject({
      message: { conversationId: conversation.id, fromMe: false },
    });
    expect(sent.find((e) => e.to === max.id)!.data).toMatchObject({ message: { fromMe: true } });
  });

  it('A28 : s’écrire à soi-même, 400 ; membre inconnu, 404 ; visiteur, 401', async () => {
    const { ada } = await trio();

    expect((await write(ada, ada)).status).toBe(400);
    expect((await write(ada, { cookie: '', id: '0123456789abcdef01234567' })).status).toBe(404);
    const anonymous = await request(app)
      .post('/api/conversations')
      .set('Origin', TEST_ORIGIN)
      .send({ memberId: ada.id, body: 'Bonjour' });
    expect(anonymous.status).toBe(401);
  });

  it('A29 : un seul message tant que la demande n’est pas acceptée ; la destinataire accepte d’abord', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;

    expect((await write(max, ada, 'Relance')).status).toBe(409);
    expect((await reply(max, conversation.id)).status).toBe(409);
    expect((await reply(ada, conversation.id)).status).toBe(409);
  });

  it('A31 : seule la destinataire accepte ; ensuite chacun écrit, et les deux sont prévenus', async () => {
    const { ada, max, zoe } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;
    const accept = (who: Member) => post(who, `/api/conversations/${conversation.id}/accept`);

    expect((await accept(max)).status).toBe(404);
    expect((await accept(zoe)).status).toBe(404);
    sent = [];
    expect((await accept(ada)).status).toBe(204);
    expect((await accept(ada)).status).toBe(204);

    // Un seul événement par participant : le deuxième « accepter » est sans effet.
    expect(
      sent
        .filter((e) => e.name === 'conversation')
        .map((e) => e.to)
        .sort(),
    ).toEqual([ada.id, max.id].sort());
    expect((await reply(ada, conversation.id)).status).toBe(201);
    expect((await reply(max, conversation.id, 'Super')).status).toBe(201);
    expect((await box(ada, 'inbox')).map((c) => c.status)).toEqual(['accepted']);
  });

  it('ignorer : la demande passe dans « ignorées », récupérable ; l’auteur ne voit rien (F8)', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;
    const before = (await get(max, `/api/conversations/${conversation.id}`)).body as unknown;

    expect((await post(ada, `/api/conversations/${conversation.id}/ignore`)).status).toBe(204);

    expect(await box(ada, 'requests')).toEqual([]);
    expect((await box(ada, 'ignored')).map((c) => c.id)).toEqual([conversation.id]);
    expect((await get(max, `/api/conversations/${conversation.id}`)).body).toEqual(before);
    expect((await post(ada, `/api/conversations/${conversation.id}/accept`)).status).toBe(204);
    expect((await box(ada, 'inbox')).map((c) => c.id)).toEqual([conversation.id]);
    expect((await post(ada, `/api/conversations/${conversation.id}/ignore`)).status).toBe(409);
  });

  it('A30 : un autre membre ne voit ni la conversation ni ses messages, et n’y écrit pas (404)', async () => {
    const { ada, max, zoe } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;

    expect((await get(zoe, `/api/conversations/${conversation.id}`)).status).toBe(404);
    expect((await get(zoe, `/api/conversations/${conversation.id}/messages`)).status).toBe(404);
    expect((await reply(zoe, conversation.id)).status).toBe(404);
    expect((await post(zoe, `/api/conversations/${conversation.id}/read`)).status).toBe(404);
  });

  it('messages : les plus récents d’abord, par curseur', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada, 'un')).body as StartBody;
    await post(ada, `/api/conversations/${conversation.id}/accept`);
    await reply(ada, conversation.id, 'deux');
    await reply(max, conversation.id, 'trois');

    const first = (await get(ada, `/api/conversations/${conversation.id}/messages?limit=2`))
      .body as { items: { body: string; fromMe: boolean }[]; nextCursor: string };
    expect(first.items.map((m) => m.body)).toEqual(['trois', 'deux']);
    expect(first.items.map((m) => m.fromMe)).toEqual([false, true]);
    const rest = (
      await get(
        ada,
        `/api/conversations/${conversation.id}/messages?limit=2&before=${first.nextCursor}`,
      )
    ).body as { items: { body: string }[]; nextCursor: null };
    expect(rest.items.map((m) => m.body)).toEqual(['un']);
    expect(rest.nextCursor).toBeNull();
  });

  it('non lus : compteurs du badge ; lire remet à zéro, sans accusé de lecture pour l’autre', async () => {
    const { ada, max } = await trio();
    const unread = async (who: Member) =>
      (await get(who, '/api/conversations/unread')).body as unknown;
    const { conversation } = (await write(max, ada)).body as StartBody;

    expect(await unread(ada)).toEqual({ inbox: 0, requests: 1 });
    expect(await unread(max)).toEqual({ inbox: 0, requests: 0 });
    await post(ada, `/api/conversations/${conversation.id}/accept`);
    expect(await unread(ada)).toEqual({ inbox: 1, requests: 0 });

    const maxBefore = (await get(max, `/api/conversations/${conversation.id}`)).body as unknown;
    expect((await post(ada, `/api/conversations/${conversation.id}/read`)).status).toBe(204);
    expect(await unread(ada)).toEqual({ inbox: 0, requests: 0 });
    expect((await get(max, `/api/conversations/${conversation.id}`)).body).toEqual(maxBefore);
  });

  it('invariant 11 : deux premiers messages simultanés, une seule conversation', async () => {
    const { ada, max } = await trio();

    const statuses = (await Promise.all([write(ada, max), write(max, ada)])).map((r) => r.status);

    expect(statuses.sort()).toEqual([201, 409]);
    expect(await ConversationModel.countDocuments()).toBe(1);
  });

  it('écrire à un membre avec qui la conversation existe : le message y va', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;
    await post(ada, `/api/conversations/${conversation.id}/accept`);

    const res = await write(ada, max, 'Rebonjour');

    expect(res.status).toBe(201);
    expect((res.body as StartBody).conversation).toMatchObject({
      id: conversation.id,
      lastMessage: { body: 'Rebonjour', fromMe: true },
    });
  });

  it('ma conversation avec un membre : pour les participants, 404 sinon', async () => {
    const { ada, max, zoe } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;

    expect(
      ((await get(ada, `/api/profiles/${max.id}/conversation`)).body as { id: string }).id,
    ).toBe(conversation.id);
    expect((await get(zoe, `/api/profiles/${max.id}/conversation`)).status).toBe(404);
  });

  it('20 premiers messages par jour et par membre, puis 429', async () => {
    const { ada, max } = await trio();
    for (let i = 0; i < 20; i++) {
      expect([201, 409]).toContain((await write(max, ada, `n° ${i}`)).status);
    }
    expect((await write(max, ada, 'de trop')).status).toBe(429);
  });
});

describe('Bloquer un membre (story 16, ADR 0015)', () => {
  const block = (who: Member, target: Member) =>
    request(app)
      .put(`/api/blocks/${target.id}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', who.cookie);
  const unblock = (who: Member, target: Member) =>
    request(app)
      .delete(`/api/blocks/${target.id}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', who.cookie);

  it('A33 : un membre bloqué ne peut plus écrire (404, comme un inconnu) ni ouvrir de conversation', async () => {
    const { ada, max, zoe } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;
    await post(ada, `/api/conversations/${conversation.id}/accept`);

    expect((await block(ada, max)).status).toBe(204);
    expect((await block(ada, zoe)).status).toBe(204);

    expect((await reply(max, conversation.id)).status).toBe(404);
    expect((await write(max, ada)).status).toBe(404);
    expect((await write(zoe, ada)).status).toBe(404);
  });

  it('celui qui bloque ne voit plus la conversation ni n’écrit (409) ; débloquer la fait revenir', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;

    await block(ada, max);
    expect(await box(ada, 'requests')).toEqual([]);
    expect((await write(ada, max)).status).toBe(409);
    expect(
      ((await get(ada, `/api/conversations/${conversation.id}`)).body as ConversationBody)
        .blockedByMe,
    ).toBe(true);
    expect(((await get(ada, '/api/blocks')).body as { items: unknown[] }).items).toEqual([
      { memberId: max.id, name: 'Max Roach', photoVersion: null },
    ]);

    expect((await unblock(ada, max)).status).toBe(204);
    expect((await unblock(ada, max)).status).toBe(204);
    expect((await box(ada, 'requests')).map((c) => c.id)).toEqual([conversation.id]);
  });

  it('F8 : le membre bloqué voit la conversation comme avant', async () => {
    const { ada, max } = await trio();
    const { conversation } = (await write(max, ada)).body as StartBody;
    const before = (await get(max, `/api/conversations/${conversation.id}`)).body as unknown;

    await block(ada, max);

    expect((await get(max, `/api/conversations/${conversation.id}`)).body).toEqual(before);
    expect((await box(max, 'inbox')).map((c) => c.id)).toEqual([conversation.id]);
  });

  it('se bloquer soi-même : 400 ; membre inconnu : 404 ; deux fois : sans effet', async () => {
    const { ada, max } = await trio();

    expect((await block(ada, ada)).status).toBe(400);
    expect((await block(ada, { cookie: '', id: '0123456789abcdef01234567' })).status).toBe(404);
    expect((await block(ada, max)).status).toBe(204);
    expect((await block(ada, max)).status).toBe(204);
  });
});
