import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { liveEvents } from '../../src/live/events-hub.js';
import { SessionModel } from '../../src/modules/identity/session.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';

useTestDatabase();

interface SseEvent {
  event?: string;
  data?: string;
  comment?: string;
  retry?: string;
}

/**
 * Un flux ouvert par fetch, lu au fil de l'eau (supertest attend la fin de la réponse, qui ne
 * vient jamais). `next()` rend le prochain bloc ; `ended()` dit si le serveur a fermé.
 */
interface OpenStream {
  status: number;
  headers: Headers;
  next(timeoutMs?: number): Promise<SseEvent>;
  ended(timeoutMs?: number): Promise<boolean>;
  close(): void;
}

const servers: Server[] = [];
const streams: OpenStream[] = [];

afterEach(async () => {
  for (const stream of streams.splice(0)) stream.close();
  await Promise.all(
    servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
  );
});

function parse(block: string): SseEvent {
  const event: SseEvent = {};
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) event.comment = line.slice(1).trim();
    else {
      const [field, ...rest] = line.split(':');
      const value = rest.join(':').trimStart();
      if (field === 'event' || field === 'data' || field === 'retry') event[field] = value;
    }
  }
  return event;
}

async function start(heartbeatMs = 60_000) {
  const app = createTestApp(undefined, { liveHeartbeatMs: heartbeatMs });
  const server = app.listen(0);
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function open(cookie?: string): Promise<OpenStream> {
    const controller = new AbortController();
    const res = await fetch(`${base}/api/events`, {
      headers: cookie ? { Cookie: cookie } : {},
      signal: controller.signal,
    });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let done = false;

    const pull = async (timeoutMs: number): Promise<string | null> => {
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          return block;
        }
        if (done) return null;
        const chunk = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Aucun événement à temps')), timeoutMs),
          ),
        ]);
        if (chunk.done) done = true;
        else buffer += decoder.decode(chunk.value as Uint8Array, { stream: true });
      }
    };

    const stream: OpenStream = {
      status: res.status,
      headers: res.headers,
      async next(timeoutMs = 2000) {
        const block = await pull(timeoutMs);
        if (block === null) throw new Error('Flux fermé');
        return parse(block);
      },
      async ended(timeoutMs = 2000) {
        try {
          while ((await pull(timeoutMs)) !== null);
          return true;
        } catch {
          return false;
        }
      },
      close: () => controller.abort(),
    };
    streams.push(stream);
    return stream;
  }

  return { app, open };
}

/** Le flux ouvert, une fois passés `retry` et `ready`. */
async function ready(stream: OpenStream): Promise<void> {
  expect(await stream.next()).toEqual({ retry: '5000' });
  expect((await stream.next()).event).toBe('ready');
}

describe('Flux d’événements (ADR 0015, #111)', () => {
  it('A34 : un visiteur reçoit 401', async () => {
    const { open } = await start();
    const stream = await open();
    expect(stream.status).toBe(401);
  });

  it('ouverture : en-têtes du flux, retry, puis ready avec le membre, sans attendre la fin', async () => {
    const { app, open } = await start();
    const cookie = await signUp(app);
    const me = (await request(app).get('/api/sessions/current').set('Cookie', cookie)).body as {
      id: string;
    };

    const stream = await open(cookie);

    expect(stream.status).toBe(200);
    expect(stream.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(stream.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(stream.headers.get('x-accel-buffering')).toBe('no');
    expect(await stream.next()).toEqual({ retry: '5000' });
    const first = await stream.next();
    expect(first.event).toBe('ready');
    expect(JSON.parse(first.data!)).toEqual({ memberId: me.id });
  });

  it('signal de vie : un commentaire à intervalle régulier', async () => {
    const { app, open } = await start(50);
    const stream = await open(await signUp(app));
    await ready(stream);

    expect(await stream.next()).toEqual({ comment: 'ping' });
    expect(await stream.next()).toEqual({ comment: 'ping' });
  });

  it('F7 : un événement envoyé à un membre n’arrive qu’à lui, sur tous ses onglets', async () => {
    const { app, open } = await start();
    const ada = await signUp(app);
    const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
    const adaId = (
      (await request(app).get('/api/sessions/current').set('Cookie', ada)).body as {
        id: string;
      }
    ).id;
    const adaTabs = [await open(ada), await open(ada)];
    const maxTab = await open(max);
    for (const tab of [...adaTabs, maxTab]) await ready(tab);

    liveEvents.current.sendTo(adaId, 'ready', { memberId: adaId });

    for (const tab of adaTabs) {
      expect(JSON.parse((await tab.next()).data!)).toEqual({ memberId: adaId });
    }
    await expect(maxTab.next(200)).rejects.toThrow('Aucun événement à temps');
  });

  it('5 flux au plus par membre, puis 429 ; un flux fermé libère sa place', async () => {
    const { app, open } = await start();
    const cookie = await signUp(app);
    const tabs: OpenStream[] = [];
    for (let i = 0; i < 5; i++) {
      tabs.push(await open(cookie));
      await ready(tabs[i]!);
    }

    expect((await open(cookie)).status).toBe(429);

    tabs[0]!.close();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await open(cookie)).status).toBe(200);
  });

  it('déconnexion : le flux de la session se ferme aussitôt', async () => {
    const { app, open } = await start();
    const cookie = await signUp(app);
    const stream = await open(cookie);
    await ready(stream);

    await request(app)
      .delete('/api/sessions/current')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', cookie);

    expect(await stream.ended(1000)).toBe(true);
  });

  it('session expirée : le flux se ferme au signal de vie suivant', async () => {
    const { app, open } = await start(50);
    const stream = await open(await signUp(app));
    await ready(stream);

    await SessionModel.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    expect(await stream.ended(1000)).toBe(true);
  });

  it('le signal de vie ne prolonge pas la session', async () => {
    const { app, open } = await start(20);
    const cookie = await signUp(app);
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await SessionModel.updateMany({}, { $set: { lastSeenAt: old } });
    // Ouvrir le flux est une vraie requête : elle prolonge la session une fois.
    const stream = await open(cookie);
    await ready(stream);
    await SessionModel.updateMany({}, { $set: { lastSeenAt: old } });

    await stream.next();
    await stream.next();

    const session = await SessionModel.findOne().lean();
    expect(session!.lastSeenAt.getTime()).toBe(old.getTime());
  });
});
