import type { mongoose } from '../../database.js';

/**
 * Ce que le module Publications demande aux Interactions : les publications qu'un membre aime.
 * Il définit le besoin ; les Interactions le remplissent au démarrage (même principe que le
 * Portfolio, voir portfolio/reactions.ts).
 */
export interface PostReactions {
  likedBy(viewerId: mongoose.Types.ObjectId, postIds: string[]): Promise<Set<string>>;
}

export const postReactions: { current: PostReactions } = {
  current: { likedBy: () => Promise.resolve(new Set()) },
};
