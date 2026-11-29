// Interface publique du module Interactions : les autres modules n'importent que ce fichier (MAI-3).
import { subscribe } from '../../events.js';
import { useTrackReactions } from '../portfolio/index.js';
import { usePostReactions } from '../posts/index.js';
import { deleteTargetComments, recountComments } from './comments.service.js';
import { deleteTargetLikes, likedBy, recountLikes } from './likes.service.js';

let wired = false;

/**
 * Branche les Interactions sur le Portfolio et les Publications, une fois par processus : elles
 * leur disent quels contenus un membre aime, et retirent likes et commentaires d'un contenu
 * supprimé (invariants 10 et 15).
 */
export function wireInteractions(): void {
  if (wired) {
    return;
  }
  wired = true;
  useTrackReactions({ likedBy: (viewer, ids) => likedBy(viewer, 'track', ids) });
  usePostReactions({ likedBy: (viewer, ids) => likedBy(viewer, 'post', ids) });
  subscribe('TrackDeleted', async ({ trackId }) => {
    await Promise.all([
      deleteTargetLikes('track', trackId),
      deleteTargetComments('track', trackId),
    ]);
  });
  subscribe('PostDeleted', async ({ postId }) => {
    await Promise.all([deleteTargetLikes('post', postId), deleteTargetComments('post', postId)]);
  });
}

/**
 * Recomptage (ADR 0014) : chaque compteur reprend le nombre réel de likes et de commentaires.
 * Renvoie le nombre de contenus corrigés pour chacun.
 */
export async function recountCounts(): Promise<{ likes: number; comments: number }> {
  const [likes, comments] = await Promise.all([recountLikes(), recountComments()]);
  return { likes, comments };
}
