// Routes HTTP du module Interactions, montées par app.ts sous /api/tracks/:trackId.
import { Router, type Request } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { addComment, deleteComment, listComments } from './comments.service.js';
import { likeTrack, unlikeTrack } from './likes.service.js';

const HOUR_MS = 60 * 60 * 1000;

type TrackParams = { trackId: string };

/** /api/tracks/:trackId/like (story 14). Identifiant déjà vérifié par le contrat. */
export function createLikeRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  router.put('/', async (req: Request<TrackParams>, res) => {
    await likeTrack(currentMember(res).accountId, req.params.trackId);
    res.status(204).end();
  });

  router.delete('/', async (req: Request<TrackParams>, res) => {
    await unlikeTrack(currentMember(res).accountId, req.params.trackId);
    res.status(204).end();
  });

  return router;
}

/** /api/tracks/:trackId/comments (story 15). Paramètres et corps déjà vérifiés par le contrat. */
export function createCommentsRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  router.get('/', async (req: Request<TrackParams>, res) => {
    const before = typeof req.query['before'] === 'string' ? req.query['before'] : undefined;
    res.json(
      await listComments(currentMember(res).accountId, req.params.trackId, {
        before,
        limit: Number(req.query['limit'] ?? 20),
      }),
    );
  });

  router.post(
    '/',
    // 30 commentaires par heure et par membre (ADR 0014), quelle que soit son adresse IP.
    limitRequests({
      limit: 30,
      windowMs: HOUR_MS,
      keyBy: (req) => (req.res ? currentMember(req.res).accountId.toString() : ''),
    }),
    async (req: Request<TrackParams>, res) => {
      const { body } = req.body as { body: string };
      const comment = await addComment(currentMember(res).accountId, req.params.trackId, body);
      res.status(201).json(comment);
    },
  );

  router.delete('/:commentId', async (req: Request<TrackParams & { commentId: string }>, res) => {
    await deleteComment(currentMember(res).accountId, req.params.trackId, req.params.commentId);
    res.status(204).end();
  });

  return router;
}
