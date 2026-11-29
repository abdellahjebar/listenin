import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { findMusicians } from '../profile/index.js';
import { TrackModel, type TrackDocument } from './track.model.js';
import { forViewer } from './reactions.js';
import { toView } from './tracks.service.js';

export type DiscoverPage = components['schemas']['DiscoverPage'];

/**
 * « Découvrir » (story 10, A15) : les pistes *membres* de tous, les plus récentes d'abord, avec
 * leur musicien. Jamais une piste privée, même pour son propriétaire (F2) : le filtre est
 * appliqué ici, par le Portfolio (DOMAIN.md). Pagination par curseur (ADR 0013) : la suite
 * commence strictement après la dernière piste reçue, quoi qu'il arrive entre-temps.
 */
export async function discoverTracks(options: {
  viewerId: mongoose.Types.ObjectId;
  before?: string;
  limit: number;
}): Promise<DiscoverPage> {
  const filter = {
    visibility: 'members',
    ...afterCursor(options.before),
  } as mongoose.mongo.Filter<TrackDocument>;

  // Une de plus que demandé : sa présence dit s'il reste une suite.
  const found = await TrackModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit);

  return {
    items: await withMusicians(options.viewerId, page.items),
    nextCursor: page.nextCursor,
  };
}

type Item = DiscoverPage['items'][number];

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
        city: musician?.city ?? '',
        instruments: (musician?.instruments ?? []) as Item['musician']['instruments'],
        genres: (musician?.genres ?? []) as Item['musician']['genres'],
      },
    };
  });
}
