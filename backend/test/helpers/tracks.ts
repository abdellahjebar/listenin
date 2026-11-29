import { readFileSync } from 'node:fs';
import type { Express } from 'express';
import request from 'supertest';
import { TEST_ORIGIN } from './app.js';

export const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/audio/${name}`, import.meta.url));

export interface TrackBody {
  id: string;
  memberId: string;
  title: string;
  visibility: 'private' | 'members';
}

/** Dépose une piste par l'API (MP3 de 2 s) et renvoie la piste créée. */
export async function depositTrack(
  app: Express,
  cookie: string,
  title = 'Blues du dimanche',
  extra: Record<string, string> = {},
): Promise<TrackBody> {
  let req = request(app)
    .post('/api/tracks')
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .field('title', title)
    .field('role', 'electric-guitar')
    .field('attestation', 'true');
  for (const [name, value] of Object.entries(extra)) {
    req = req.field(name, value);
  }
  const res = await req.attach('file', fixture('short.mp3'), 'morceau.mp3');
  if (res.status !== 201) {
    throw new Error(`Dépôt impossible : ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body as TrackBody;
}
