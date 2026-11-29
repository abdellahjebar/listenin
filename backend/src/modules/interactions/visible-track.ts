import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { findVisibleTrackOwner } from '../portfolio/index.js';

export interface VisibleTrack {
  id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
}

/**
 * Une piste que ce membre peut voir : la sienne, ou une piste *membres*. Sinon 404, sans révéler
 * qu'elle existe (A22, A25). La règle reste celle du Portfolio : il est seul à l'appliquer.
 */
export async function visibleTrack(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<VisibleTrack> {
  const id = new mongoose.Types.ObjectId(trackId);
  const ownerId = await findVisibleTrackOwner(viewerId, id);
  if (!ownerId) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  return { id, ownerId };
}
