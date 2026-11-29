// Interface publique du module Interactions : les autres modules n'importent que ce fichier (MAI-3).
import { subscribe } from '../../events.js';
import { useTrackReactions } from '../portfolio/index.js';
import { deleteTrackLikes, likedBy } from './likes.service.js';

export { recountLikes } from './likes.service.js';

let wired = false;

/**
 * Branche les Interactions sur le Portfolio, une fois par processus : elles lui disent quelles
 * pistes un membre aime, et retirent les likes d'une piste supprimée (invariant 10).
 */
export function wireInteractions(): void {
  if (wired) {
    return;
  }
  wired = true;
  useTrackReactions({ likedBy });
  subscribe('TrackDeleted', ({ trackId }) => deleteTrackLikes(trackId));
}
