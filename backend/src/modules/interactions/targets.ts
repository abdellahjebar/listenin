import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { adjustCount, findVisibleTrackOwner, resetCounts } from '../portfolio/index.js';
import { adjustPostCount, findPostAuthor, resetPostCounts } from '../posts/index.js';

/** Ce qu'un like ou un commentaire vise (ADR 0016). */
export type TargetType = 'track' | 'post';
export type Counter = 'likeCount' | 'commentCount';

export interface VisibleTarget {
  type: TargetType;
  id: mongoose.Types.ObjectId;
  /** Le propriétaire de la piste ou l'auteur de la publication. */
  ownerId: mongoose.Types.ObjectId;
}

/**
 * Une cible que ce membre peut voir : une piste (la sienne, ou *membres*, selon le Portfolio)
 * ou une publication (visible de tous les membres). Sinon 404, sans révéler qu'elle existe
 * (A22, A25, A38). Les règles restent celles du module qui possède la cible.
 */
export async function visibleTarget(
  viewerId: mongoose.Types.ObjectId,
  type: TargetType,
  rawId: string,
): Promise<VisibleTarget> {
  const id = new mongoose.Types.ObjectId(rawId);
  const ownerId =
    type === 'track' ? await findVisibleTrackOwner(viewerId, id) : await findPostAuthor(id);
  if (!ownerId) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  return { type, id, ownerId };
}

/** Un de plus ou un de moins au compteur de la cible, écrit par le module qui la possède. */
export function adjustTargetCount(target: VisibleTarget, counter: Counter, delta: 1 | -1) {
  return target.type === 'track'
    ? adjustCount(target.id, counter, delta)
    : adjustPostCount(target.id, counter, delta);
}

/** Remet un compteur au nombre réel, pour chaque cible d'un type. */
export function resetTargetCounts(
  type: TargetType,
  counter: Counter,
  counts: Map<string, number>,
): Promise<number> {
  return type === 'track' ? resetCounts(counter, counts) : resetPostCounts(counter, counts);
}

export const TARGET_TYPES: TargetType[] = ['track', 'post'];
