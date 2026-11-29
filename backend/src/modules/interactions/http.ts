// Routes HTTP du module Interactions, montées par app.ts sous /api/tracks/:trackId/like.
import { Router, type Request } from 'express';
import { currentMember, requireSession } from '../identity/index.js';
import { likeTrack, unlikeTrack } from './likes.service.js';

export function createLikeRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  // Identifiant déjà vérifié par le contrat (24 caractères hexadécimaux).
  router.put('/', async (req: Request<{ trackId: string }>, res) => {
    await likeTrack(currentMember(res).accountId, req.params.trackId);
    res.status(204).end();
  });

  router.delete('/', async (req: Request<{ trackId: string }>, res) => {
    await unlikeTrack(currentMember(res).accountId, req.params.trackId);
    res.status(204).end();
  });

  return router;
}
