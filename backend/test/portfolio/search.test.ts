import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { mongoose } from '../../src/database.js';
import { TrackModel } from '../../src/modules/portfolio/track.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';
import { depositTrack } from '../helpers/tracks.js';

useTestDatabase();

let app: Express;

beforeEach(() => {
  app = createTestApp();
});

interface Page {
  items: { track: { title: string }; musician: { name: string } }[];
  total: number;
}

const search = (cookie: string | undefined, query: string) => {
  const req = request(app).get(`/api/tracks/search?${query}`);
  return cookie ? req.set('Cookie', cookie) : req;
};
const titles = (res: request.Response) => (res.body as Page).items.map((item) => item.track.title);

async function share(cookie: string, title: string) {
  const track = await depositTrack(app, cookie, title);
  await request(app)
    .patch(`/api/tracks/${track.id}`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send({ visibility: 'members' });
  return track;
}

describe('A17 : chercher des pistes (story 12)', () => {
  let ada: string;
  let max: string;

  beforeEach(async () => {
    ada = await signUp(app);
    max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
    await share(ada, 'Blues du dimanche');
    await share(max, 'Nuit à Nice');
    await share(max, 'Été caniculaire');
    await depositTrack(app, ada, 'Blues secret');
  });

  it('par les mots du titre, avec le musicien', async () => {
    const res = await search(max, 'q=blues');

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Blues du dimanche']);
    expect((res.body as Page).items[0]?.musician.name).toBe(MEMBER.name);
    expect(res.body).toMatchObject({ total: 1, page: 1 });
  });

  it.each([
    ['majuscules', 'q=BLUES', ['Blues du dimanche']],
    ['sans accents', 'q=ete', ['Été caniculaire']],
    ['plusieurs mots', 'q=nuit%20nice', ['Nuit à Nice']],
    ['petits mots ignorés', 'q=la%20nuit', ['Nuit à Nice']],
  ])('%s', async (_cas, query, expected) => {
    expect(titles(await search(ada, query))).toEqual(expected);
  });

  it('un début de mot ne suffit pas : « blu » ne trouve pas « blues » (ADR 0005)', async () => {
    expect(titles(await search(ada, 'q=blu'))).toEqual([]);
  });

  it('F2 : jamais une piste privée, même pour son propriétaire', async () => {
    const res = await search(ada, 'q=secret');

    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('guillemets et signe moins ne changent pas le sens : ce sont des mots', async () => {
    expect(titles(await search(ada, `q=${encodeURIComponent('-blues')}`))).toEqual([
      'Blues du dimanche',
    ]);
    expect(titles(await search(ada, `q=${encodeURIComponent('"')}`))).toEqual([]);
  });

  it('par pages, avec le total', async () => {
    await share(ada, 'Blues du lundi');
    await share(ada, 'Blues du mardi');

    const first = await search(ada, 'q=blues&pageSize=2');
    const second = await search(ada, 'q=blues&pageSize=2&page=2');

    expect(first.body).toMatchObject({ total: 3 });
    expect([...titles(first), ...titles(second)].sort()).toEqual([
      'Blues du dimanche',
      'Blues du lundi',
      'Blues du mardi',
    ]);
  });

  it('A17 : un visiteur ne cherche pas (401) ; recherche vide : 400', async () => {
    expect((await search(undefined, 'q=blues')).status).toBe(401);
    expect((await search(ada, 'q=')).status).toBe(400);
  });

  it('PERF-2 : servi par l’index texte, sans parcours complet', async () => {
    const plan = (await TrackModel.find({
      visibility: 'members',
      $text: mongoose.trusted({ $search: 'blues', $language: 'none' }),
    }).explain('queryPlanner')) as unknown as { queryPlanner: { winningPlan: unknown } };

    const text = JSON.stringify(plan.queryPlanner.winningPlan);
    expect(text).toMatch(/TEXT_MATCH|TEXT/);
    expect(text).not.toContain('COLLSCAN');
  });
});
