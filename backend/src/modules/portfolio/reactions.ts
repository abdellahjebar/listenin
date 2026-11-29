import type { mongoose } from '../../database.js';
import type { TrackView } from './tracks.service.js';

/**
 * Ce que le Portfolio demande aux Interactions pour décrire une piste à un membre : les pistes
 * qu'il aime. Le Portfolio définit le besoin, les Interactions le remplissent au démarrage
 * (voir index.ts) : aucune dépendance du Portfolio vers elles.
 */
export interface TrackReactions {
  likedBy(viewerId: mongoose.Types.ObjectId, trackIds: string[]): Promise<Set<string>>;
}

export const trackReactions: { current: TrackReactions } = {
  current: { likedBy: () => Promise.resolve(new Set()) },
};

/** Les pistes telles que ce membre les voit : `likedByMe` en une seule requête (ADR 0014). */
export async function forViewer<T extends TrackView>(
  viewerId: mongoose.Types.ObjectId,
  views: T[],
): Promise<T[]> {
  if (views.length === 0) {
    return views;
  }
  const liked = await trackReactions.current.likedBy(
    viewerId,
    views.map((view) => view.id),
  );
  return views.map((view) => ({ ...view, likedByMe: liked.has(view.id) }));
}
