import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { withMusicians } from './discover.service.js';
import { TrackModel, type TrackDocument } from './track.model.js';

export type TrackSearchPage = components['schemas']['TrackSearchPage'];

/**
 * Les mots tels quels : guillemets et signe moins perdent leur sens d'opérateur pour l'index
 * texte (expression exacte, exclusion), la recherche porte simplement sur des mots.
 */
const asPlainWords = (q: string) => q.replace(/["-]/g, ' ').trim();

/**
 * Pistes *membres* dont le titre contient ces mots (story 12, A17) : jamais une privée, même
 * pour son propriétaire (F2). Mots entiers seulement (ADR 0005) ; un titre qui contient
 * plusieurs des mots vient avant. Tri par pertinence, puis date.
 */
export async function searchTracks(options: {
  viewerId: mongoose.Types.ObjectId;
  q: string;
  page: number;
  pageSize: number;
}): Promise<TrackSearchPage> {
  const words = asPlainWords(options.q);
  const empty = { items: [], page: options.page, pageSize: options.pageSize, total: 0 };
  if (!words) {
    return empty;
  }
  const filter: mongoose.mongo.Filter<TrackDocument> = {
    visibility: 'members',
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    $text: mongoose.trusted({ $search: words, $language: 'none' }),
  };
  const [tracks, total] = await Promise.all([
    TrackModel.find(filter, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' }, createdAt: -1, _id: -1 })
      .skip((options.page - 1) * options.pageSize)
      .limit(options.pageSize)
      .lean(),
    TrackModel.countDocuments(filter),
  ]);
  return {
    items: await withMusicians(options.viewerId, tracks),
    page: options.page,
    pageSize: options.pageSize,
    total,
  };
}
