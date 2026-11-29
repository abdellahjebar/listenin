import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { findMusicians } from '../profile/index.js';
import { TrackModel, type TrackDocument } from './track.model.js';
import { forViewer } from './reactions.js';
import { toView } from './tracks.service.js';

export type DiscoverPage = components['schemas']['DiscoverPage'];

interface Cursor {
  createdAt: Date;
  id: mongoose.Types.ObjectId;
}

/** Curseur opaque (ADR 0013) : date et identifiant de la dernière piste reçue, en base64url. */
export function encodeCursor(track: Pick<TrackDocument, 'createdAt' | '_id'>): string {
  return Buffer.from(`${track.createdAt.getTime()}.${track._id.toString()}`).toString('base64url');
}

function decodeCursor(raw: string): Cursor {
  const match = /^(\d{1,15})\.([0-9a-f]{24})$/.exec(Buffer.from(raw, 'base64url').toString());
  if (!match) {
    throw new ApiError(400, 'InvalidCursor', 'Curseur illisible');
  }
  return { createdAt: new Date(Number(match[1])), id: new mongoose.Types.ObjectId(match[2]) };
}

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
  const filter: mongoose.mongo.Filter<TrackDocument> = { visibility: 'members' };
  if (options.before) {
    const cursor = decodeCursor(options.before);
    // Opérateurs écrits par le serveur : marqués sûrs pour sanitizeFilter (ADR 0008).
    filter.$or = [
      { createdAt: mongoose.trusted({ $lt: cursor.createdAt }) },
      { createdAt: cursor.createdAt, _id: mongoose.trusted({ $lt: cursor.id }) },
    ];
  }

  // Une de plus que demandé : sa présence dit s'il reste une suite.
  const found = await TrackModel.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const tracks = found.slice(0, options.limit);
  const last = tracks.at(-1);

  return {
    items: await withMusicians(options.viewerId, tracks),
    nextCursor: found.length > options.limit && last ? encodeCursor(last) : null,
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
