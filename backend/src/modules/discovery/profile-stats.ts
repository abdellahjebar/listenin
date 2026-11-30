// Les chiffres d'un profil : le module Découverte lit le Profil, le Portfolio et les
// Publications par leurs interfaces publiques (MAI-3), sans qu'aucun d'eux ne dépende des autres.
import { Router, type Request } from 'express';
import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { requireSession } from '../identity/index.js';
import { memberTrackStats } from '../portfolio/index.js';
import { memberPostStats } from '../posts/index.js';
import { findProfileName } from '../profile/index.js';

export type ProfileStats = components['schemas']['ProfileStats'];

/** Morceaux *membres*, publications et j'aime reçus (F1 : rien des pistes privées). */
export async function profileStats(memberId: string): Promise<ProfileStats> {
  const id = new mongoose.Types.ObjectId(memberId);
  if ((await findProfileName(id)) === null) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  const [tracks, posts] = await Promise.all([memberTrackStats(id), memberPostStats(id)]);
  return { tracks: tracks.count, posts: posts.count, likesReceived: tracks.likes + posts.likes };
}

/** /api/profiles/:memberId/stats */
export function createProfileStatsRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);
  router.get('/', async (req: Request<{ memberId: string }>, res) => {
    res.json(await profileStats(req.params.memberId));
  });
  return router;
}
