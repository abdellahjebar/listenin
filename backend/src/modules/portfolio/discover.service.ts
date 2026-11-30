import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { afterCursor } from '../../pagination.js';
import { findMusicians } from '../profile/index.js';
import { TrackModel, type TrackDocument } from './track.model.js';
import { forViewer } from './reactions.js';
import { toView } from './tracks.service.js';

export type TrackItem = components['schemas']['TrackItem'];
export type TrackFeedItem = components['schemas']['DiscoverTrackItem'];

/**
 * Les pistes du fil « Découvrir » après ce curseur (story 10, ADR 0013), avec leur musicien.
 * Jamais une piste privée, même pour son propriétaire (F2) : le filtre est appliqué ici, par le
 * Portfolio (DOMAIN.md). Le module Découverte les fusionne avec les publications (ADR 0016).
 */
export async function feedTracks(
  viewerId: mongoose.Types.ObjectId,
  options: { before?: string; limit: number },
): Promise<TrackFeedItem[]> {
  const filter = {
    visibility: 'members',
    ...afterCursor(options.before),
  } as mongoose.mongo.Filter<TrackDocument>;
  const tracks = await TrackModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit)
    .lean();
  const items = await withMusicians(viewerId, tracks);
  return items.map((item) => ({ kind: 'track', ...item }));
}

type Item = TrackItem;

/**
 * Chaque piste, telle que ce membre la voit, avec son musicien lu par l'interface du Profil
 * (MAI-3). Une requête pour les musiciens, une pour les likes, quelle que soit la page.
 */
export async function withMusicians(
  viewerId: mongoose.Types.ObjectId,
  tracks: TrackDocument[],
): Promise<Item[]> {
  const owners = [...new Set(tracks.map((track) => track.ownerId.toString()))];
  const [musicians, views] = await Promise.all([
    findMusicians(owners.map((id) => new mongoose.Types.ObjectId(id))),
    forViewer(viewerId, tracks.map(toView)),
  ]);
  return tracks.map((track, index) => {
    const memberId = track.ownerId.toString();
    const musician = musicians.get(memberId);
    return {
      track: views[index]!,
      musician: {
        memberId,
        name: musician?.name ?? '',
        photoVersion: musician?.photoVersion ?? null,
        city: musician?.city ?? '',
        instruments: (musician?.instruments ?? []) as Item['musician']['instruments'],
        genres: (musician?.genres ?? []) as Item['musician']['genres'],
      },
    };
  });
}
