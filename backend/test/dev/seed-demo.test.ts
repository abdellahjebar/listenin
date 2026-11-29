import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { assertLocal, DEMO_PASSWORD, seedDemo, TEST_ACCOUNT } from '../../src/dev/seed-demo.js';
import { createLogger } from '../../src/logger.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { sessionCookieOf } from '../helpers/session.js';

useTestDatabase();

describe('jeu de démonstration (npm run seed:demo)', () => {
  it('refuse une base qui n’est pas locale', () => {
    expect(() => assertLocal('mongodb+srv://cluster.example.net/listenin')).toThrow();
    expect(() => assertLocal('mongodb://db.example.net:27017/listenin')).toThrow();
    expect(() => assertLocal('mongodb://127.0.0.1:27017/listenin')).not.toThrow();
  });

  it('rend jouable le scénario de démonstration : une bassiste trouve un guitariste blues à Nice', async () => {
    const counts = await seedDemo(createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'info' }));
    expect(counts.musicians).toBe(11);
    expect(counts.tracks).toBeGreaterThan(15);

    const app = createTestApp();
    const login = async (email: string, password: string) =>
      sessionCookieOf(
        await request(app)
          .post('/api/sessions')
          .set('Origin', TEST_ORIGIN)
          .send({ email, password }),
      )!;

    // Ada, bassiste, cherche « guitare électrique, blues, Nice ».
    const ada = await login('ada.lovelace@example.com', DEMO_PASSWORD);
    const found = await request(app)
      .get('/api/profiles/search?instrument=electric-guitar&genre=blues&city=nice')
      .set('Cookie', ada);
    const names = (found.body as { items: { name: string }[] }).items.map((m) => m.name);
    expect(names).toEqual(['Jimi Leclerc', 'Test ListenIn']);

    // Elle écoute ses morceaux : seulement ceux ouverts aux membres.
    const jimiId = (found.body as { items: { memberId: string }[] }).items[0]!.memberId;
    const tracks = await request(app).get(`/api/profiles/${jimiId}/tracks`).set('Cookie', ada);
    expect(tracks.body).toMatchObject({ total: 2 });

    // Le compte de test se connecte, et Découvrir montre la plus récente en tête.
    const test = await login(TEST_ACCOUNT.email, TEST_ACCOUNT.password);
    const feed = await request(app).get('/api/tracks/discover').set('Cookie', test);
    expect((feed.body as { items: { track: { title: string } }[] }).items[0]?.track.title).toBe(
      'Nuit sur la Promenade',
    );
  }, 120_000);
});
