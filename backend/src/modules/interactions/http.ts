// Routes HTTP du module Interactions, montées par app.ts sous /api/tracks/:trackId et
// /api/posts/:postId (ADR 0014, 0016). Paramètres et corps déjà vérifiés par le contrat.
import { Router, type Request } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { addComment, deleteComment, listComments } from './comments.service.js';
import { like, unlike } from './likes.service.js';
import type { TargetType } from './targets.js';

const HOUR_MS = 60 * 60 * 1000;

/** Le nom du paramètre d'adresse qui porte la cible : `trackId` ou `postId`. */
const PARAM: Record<TargetType, string> = { track: 'trackId', post: 'postId' };

type Params = Record<string, string>;

const targetIdOf = (type: TargetType, req: Request<Params>) => req.params[PARAM[type]]!;

/** …/like (stories 14 et 17). */
export function createLikeRouter(type: TargetType): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  router.put('/', async (req: Request<Params>, res) => {
    await like(currentMember(res).accountId, type, targetIdOf(type, req));
    res.status(204).end();
  });

  router.delete('/', async (req: Request<Params>, res) => {
    await unlike(currentMember(res).accountId, type, targetIdOf(type, req));
    res.status(204).end();
  });

  return router;
}

/**
 * …/comments (stories 15 et 17). Une seule limite de 30 commentaires par heure et par membre,
 * pistes et publications confondues (ADR 0014) : le limiteur est créé une fois et partagé.
 */
export function createCommentsRouters(): Record<TargetType, Router> {
  const perHour = limitRequests({
    limit: 30,
    windowMs: HOUR_MS,
    keyBy: (req) => (req.res ? currentMember(req.res).accountId.toString() : ''),
  });
  const build = (type: TargetType): Router => {
    const router = Router({ mergeParams: true });
    router.use(requireSession);

    router.get('/', async (req: Request<Params>, res) => {
      const before = typeof req.query['before'] === 'string' ? req.query['before'] : undefined;
      res.json(
        await listComments(currentMember(res).accountId, type, targetIdOf(type, req), {
          before,
          limit: Number(req.query['limit'] ?? 20),
        }),
      );
    });

    router.post('/', perHour, async (req: Request<Params>, res) => {
      const { body } = req.body as { body: string };
      const comment = await addComment(
        currentMember(res).accountId,
        type,
        targetIdOf(type, req),
        body,
      );
      res.status(201).json(comment);
    });

    router.delete('/:commentId', async (req: Request<Params>, res) => {
      await deleteComment(
        currentMember(res).accountId,
        type,
        targetIdOf(type, req),
        req.params['commentId']!,
      );
      res.status(204).end();
    });

    return router;
  };
  return { track: build('track'), post: build('post') };
}
