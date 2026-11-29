// Interface publique du module Interactions : les autres modules n'importent que ce fichier (MAI-3).
import { subscribe } from '../../events.js';
import { useTrackReactions } from '../portfolio/index.js';
import { deleteTrackComments, recountComments } from './comments.service.js';
import { deleteTrackLikes, likedBy, recountLikes } from './likes.service.js';

let wired = false;

/**
 * Branche les Interactions sur le Portfolio, une fois par processus : elles lui disent quelles
 * pistes un membre aime, et retirent likes et commentaires d'une piste supprimée (invariant 10).
 */
export function wireInteractions(): void {
  if (wired) {
    return;
  }
  wired = true;
  useTrackReactions({ likedBy });
  subscribe('TrackDeleted', async ({ trackId }) => {
    await Promise.all([deleteTrackLikes(trackId), deleteTrackComments(trackId)]);
  });
}

/**
 * Recomptage (ADR 0014) : chaque compteur reprend le nombre réel de likes et de commentaires.
 * Renvoie le nombre de pistes corrigées pour chacun.
 */
export async function recountCounts(): Promise<{ likes: number; comments: number }> {
  const [likes, comments] = await Promise.all([recountLikes(), recountComments()]);
  return { likes, comments };
}
