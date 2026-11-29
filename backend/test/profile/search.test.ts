import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProfileModel, SEARCH_COLLATION } from '../../src/modules/profile/profile.model.js';
import { createTestApp, TEST_ORIGIN } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { MEMBER, signUp } from '../helpers/session.js';

useTestDatabase();

let app: Express;

beforeEach(() => {
  app = createTestApp();
});

interface Page {
  items: { name: string; city: string; instruments: string[]; genres: string[] }[];
  total: number;
  page: number;
}

/** Un musicien inscrit avec ce profil ; renvoie son cookie. */
async function musician(name: string, instruments: string[], genres: string[], city: string) {
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}@example.com`;
  const cookie = await signUp(app, { ...MEMBER, name, email });
  await request(app)
    .put('/api/profiles/me')
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send({ name, instruments, genres, city, bio: '', contact: null });
  return cookie;
}

const search = (cookie: string | undefined, query: string) => {
  const req = request(app).get(`/api/profiles/search?${query}`);
  return cookie ? req.set('Cookie', cookie) : req;
};
const names = (res: request.Response) => (res.body as Page).items.map((item) => item.name);

describe('A16 : chercher des musiciens (story 11)', () => {
  let me: string;

  beforeEach(async () => {
    me = await musician('Moi Même', ['electric-guitar'], ['blues'], 'Nice');
    await musician('Bertrand Basse', ['bass-guitar'], ['blues', 'jazz'], 'Nice');
    await musician('Alice Guitare', ['electric-guitar'], ['blues'], 'Nice');
    await musician('Chloé Guitare', ['electric-guitar'], ['rock'], 'Antibes');
    await musician('Damien Guitare', ['electric-guitar'], ['blues'], 'Cannes');
  });

  it('tous les critères donnés sont remplis ; tri par nom ; sans soi-même', async () => {
    const res = await search(me, 'instrument=electric-guitar&genre=blues&city=Nice');

    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Alice Guitare']);
    expect(res.body).toMatchObject({ total: 1, page: 1 });
    expect((res.body as Page).items[0]).toMatchObject({
      city: 'Nice',
      instruments: ['electric-guitar'],
      genres: ['blues'],
    });
  });

  it('un seul critère : instrument', async () => {
    expect(names(await search(me, 'instrument=electric-guitar'))).toEqual([
      'Alice Guitare',
      'Chloé Guitare',
      'Damien Guitare',
    ]);
  });

  it.each(['nice', 'NICE', 'Nicé', '  Nice  '])(
    'ville « %s » : même résultat, sans tenir compte de la casse ni des accents',
    async (city) => {
      expect(names(await search(me, `city=${encodeURIComponent(city)}`))).toEqual([
        'Alice Guitare',
        'Bertrand Basse',
      ]);
    },
  );

  it('par pages, avec le total', async () => {
    const first = await search(me, 'instrument=electric-guitar&pageSize=2');
    const second = await search(me, 'instrument=electric-guitar&pageSize=2&page=2');

    expect(names(first)).toEqual(['Alice Guitare', 'Chloé Guitare']);
    expect(names(second)).toEqual(['Damien Guitare']);
    expect(first.body).toMatchObject({ total: 3 });
  });

  it('aucun résultat : liste vide, total 0', async () => {
    const res = await search(me, 'instrument=harp');

    expect(res.body).toMatchObject({ items: [], total: 0 });
  });

  it('aucun critère : 400 CriteriaRequired ; critère inconnu : 400', async () => {
    expect((await search(me, '')).body).toMatchObject({ error: { code: 'CriteriaRequired' } });
    expect((await search(me, 'city=%20%20')).status).toBe(400);
    expect((await search(me, 'instrument=kazoo')).status).toBe(400);
  });

  it('A16 : un visiteur ne cherche pas (401)', async () => {
    expect((await search(undefined, 'city=Nice')).status).toBe(401);
  });

  it.each([
    ['instrument', { instruments: 'electric-guitar' }],
    ['genre', { genres: 'blues' }],
    ['ville', { city: 'nice' }],
  ])('PERF-2 : critère %s servi par un index, sans parcours complet', async (_cas, filter) => {
    const plan = (await ProfileModel.find(filter)
      .collation(SEARCH_COLLATION)
      .sort({ name: 1, _id: 1 })
      .explain('queryPlanner')) as unknown as { queryPlanner: { winningPlan: unknown } };

    const text = JSON.stringify(plan.queryPlanner.winningPlan);
    expect(text).toContain('IXSCAN');
    expect(text).not.toContain('COLLSCAN');
  });
});
