import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { DemoSound } from '../../src/dev/demo-sounds.js';
import {
  assertLocal,
  DEMO_PASSWORD,
  replaceDemoAudio,
  seedDemo,
  TEST_ACCOUNT,
} from '../../src/dev/seed-demo.js';
import { LikeModel } from '../../src/modules/interactions/like.model.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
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

  it('de vrais sons : en rotation sur les pistes, avec leur durée et leurs pics ; remplacés sans rien effacer', async () => {
    const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'info' });
    const sound = (name: string, seconds: number, peak: number): DemoSound => ({
      name,
      content: Buffer.from(`ID3${name}`),
      durationSeconds: seconds,
      peaks: Array<number>(1000).fill(peak),
    });
    await seedDemo(logger, [sound('a.mp3', 180, 0.5), sound('b.mp3', 200, 0.7)]);

    const tracks = await TrackModel.find().sort({ _id: 1 });
    expect(tracks.slice(0, 3).map((t) => t.audio.durationSeconds)).toEqual([180, 200, 180]);
    expect(tracks[1]!.peaks![0]).toBe(0.7);

    // Une base déjà vivante : un like sur une piste de démo survit au changement de son.
    const liked = tracks[0]!;
    await LikeModel.create({
      memberId: tracks[1]!.ownerId,
      targetType: 'track',
      targetId: liked._id,
    });
    const replaced = await replaceDemoAudio([sound('c.mp3', 240, 0.9)]);

    expect(replaced).toBe(tracks.length);
    const after = await TrackModel.findById(liked._id);
    expect(after!.audio.durationSeconds).toBe(240);
    expect(after!.audio.fileId.toString()).not.toBe(liked.audio.fileId.toString());
    expect(after!.peaks![0]).toBe(0.9);
    expect(await LikeModel.countDocuments({ targetId: liked._id })).toBe(1);
  }, 120_000);
});
