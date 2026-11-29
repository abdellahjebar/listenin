import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProfileModel } from '../../src/modules/profile/profile.model.js';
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

interface DiscoverBody {
  items: {
    track: { id: string; title: string; caption: string; visibility: string };
    musician: { memberId: string; name: string; city: string; instruments: string[] };
  }[];
  nextCursor: string | null;
}

const discover = (cookie?: string, query = '') => {
  const req = request(app).get(`/api/tracks/discover${query}`);
  return cookie ? req.set('Cookie', cookie) : req;
};
const titles = (res: request.Response) =>
  (res.body as DiscoverBody).items.map((item) => item.track.title);
const patch = (cookie: string, id: string, body: object) =>
  request(app)
    .patch(`/api/tracks/${id}`)
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send(body);

/** Dépose une piste et l'ouvre aux membres. */
async function share(cookie: string, title: string, extra: Record<string, string> = {}) {
  const track = await depositTrack(app, cookie, title, extra);
  await patch(cookie, track.id, { visibility: 'members' });
  return track;
}

async function twoMembers() {
  const ada = await signUp(app);
  const max = await signUp(app, { ...MEMBER, name: 'Max Roach', email: 'max@example.com' });
  return { ada, max };
}

describe('A15 : Découvrir (story 10)', () => {
  it('les pistes membres de tous, les plus récentes d’abord, avec leur musicien et leur légende', async () => {
    const { ada, max } = await twoMembers();
    await share(ada, 'Première');
    await share(max, 'Deuxième', { caption: 'Enregistré en live, je cherche un batteur !' });

    const res = await discover(ada);

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Deuxième', 'Première']);
    const [first] = (res.body as DiscoverBody).items;
    expect(first?.track.caption).toBe('Enregistré en live, je cherche un batteur !');
    expect(first?.musician).toMatchObject({ name: 'Max Roach', city: '', instruments: [] });
    expect((res.body as DiscoverBody).nextCursor).toBeNull();
  });

  it('A15 : un visiteur ne voit pas le fil (401)', async () => {
    expect((await discover()).status).toBe(401);
  });

  it('F2 : jamais une piste privée, même pour son propriétaire', async () => {
    const { ada } = await twoMembers();
    await depositTrack(app, ada, 'Privée');
    await share(ada, 'Partagée');

    expect(titles(await discover(ada))).toEqual(['Partagée']);
  });

  it('invariant 8 : rendue privée, elle disparaît aussitôt du fil', async () => {
    const { ada, max } = await twoMembers();
    const track = await share(ada, 'Bientôt privée');

    await patch(ada, track.id, { visibility: 'private' });

    expect(titles(await discover(max))).toEqual([]);
  });

  it('musicien sans profil (cas rare) : la piste reste, son nom est vide', async () => {
    const { ada, max } = await twoMembers();
    await share(ada, 'Orpheline');
    await ProfileModel.deleteMany({ name: MEMBER.name });

    const [item] = ((await discover(max)).body as DiscoverBody).items;

    expect(item?.musician).toMatchObject({ name: '', instruments: [] });
  });
});

describe('ADR 0013 : pagination par curseur', () => {
  it('par portions, jusqu’au bout du fil, sans doublon', async () => {
    const { ada } = await twoMembers();
    for (const title of ['1', '2', '3', '4', '5']) await share(ada, title);

    const first = await discover(ada, '?limit=2');
    const second = await discover(
      ada,
      `?limit=2&before=${(first.body as DiscoverBody).nextCursor}`,
    );
    const third = await discover(
      ada,
      `?limit=2&before=${(second.body as DiscoverBody).nextCursor}`,
    );

    expect([titles(first), titles(second), titles(third)]).toEqual([['5', '4'], ['3', '2'], ['1']]);
    expect((third.body as DiscoverBody).nextCursor).toBeNull();
  });

  it('une piste publiée entre deux chargements ne décale rien', async () => {
    const { ada, max } = await twoMembers();
    for (const title of ['1', '2', '3', '4']) await share(ada, title);
    const first = await discover(max, '?limit=2');

    await share(ada, 'Nouvelle');
    const second = await discover(
      max,
      `?limit=2&before=${(first.body as DiscoverBody).nextCursor}`,
    );

    expect(titles(first)).toEqual(['4', '3']);
    expect(titles(second)).toEqual(['2', '1']);
  });

  it('une piste rendue privée entre deux chargements n’en fait sauter aucune', async () => {
    const { ada, max } = await twoMembers();
    const tracks = [];
    for (const title of ['1', '2', '3', '4']) tracks.push(await share(ada, title));
    const first = await discover(max, '?limit=2');

    await patch(ada, tracks[3]!.id, { visibility: 'private' });
    const second = await discover(
      max,
      `?limit=2&before=${(first.body as DiscoverBody).nextCursor}`,
    );

    expect(titles(second)).toEqual(['2', '1']);
  });

  it.each([
    ['curseur illisible', '?before=bm9uLXZhbGlkZQ', 'InvalidCursor'],
    ['curseur hors format', '?before=pas%20un%20curseur', 'ValidationError'],
    ['plus de 50 par appel (PERF-1)', '?limit=51', 'ValidationError'],
  ])('refuse : %s (400)', async (_cas, query, code) => {
    const { ada } = await twoMembers();

    const res = await discover(ada, query);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code } });
  });

  it('PERF-2 : la base passe par l’index, sans parcours complet', async () => {
    const plan = (await TrackModel.find({ visibility: 'members' })
      .sort({ createdAt: -1, _id: -1 })
      .limit(21)
      .explain('queryPlanner')) as unknown as { queryPlanner: { winningPlan: unknown } };

    const text = JSON.stringify(plan.queryPlanner.winningPlan);
    expect(text).toContain('IXSCAN');
    expect(text).not.toContain('COLLSCAN');
  });
});

describe('Légende d’une piste', () => {
  it('au dépôt et à la modification ; 280 caractères au plus', async () => {
    const { ada } = await twoMembers();
    const track = await depositTrack(app, ada, 'Avec légende', { caption: '  Live au Shapko  ' });
    expect((await TrackModel.findById(track.id).lean())?.caption).toBe('Live au Shapko');

    const updated = await patch(ada, track.id, { caption: 'Nouvelle légende' });
    expect(updated.body).toMatchObject({ caption: 'Nouvelle légende' });

    expect((await patch(ada, track.id, { caption: 'a'.repeat(281) })).status).toBe(400);
    const refused = await request(app)
      .post('/api/tracks')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', ada)
      .field('title', 'Trop long')
      .field('role', 'piano')
      .field('attestation', 'true')
      .field('caption', 'a'.repeat(281))
      .attach('file', Buffer.from('x'), 'a.mp3');
    expect(refused.status).toBe(400);
  });
});
