// Routes HTTP du module Publications (ADR 0016), montées par app.ts. Paramètres et corps déjà
// vérifiés par le contrat.
import { Router, type Request } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { createPost, deletePost, getPost, listMemberPosts, updatePost } from './posts.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

type PostParams = { postId: string };

/** /api/posts (story 17). */
export function createPostsRouter(): Router {
  const router = Router();
  router.use(requireSession);

  router.post(
    '/',
    // 10 publications par jour et par membre (ADR 0016).
    limitRequests({
      limit: 10,
      windowMs: DAY_MS,
      keyBy: (req) => (req.res ? currentMember(req.res).accountId.toString() : ''),
    }),
    async (req, res) => {
      const { body } = req.body as { body: string };
      const post = await createPost(currentMember(res).accountId, body);
      res.status(201).location(`/api/posts/${post.id}`).json(post);
    },
  );

  router.get('/:postId', async (req: Request<PostParams>, res) => {
    res.json(await getPost(currentMember(res).accountId, req.params.postId));
  });

  router.patch('/:postId', async (req: Request<PostParams>, res) => {
    const { body } = req.body as { body: string };
    res.json(await updatePost(currentMember(res).accountId, req.params.postId, body));
  });

  router.delete('/:postId', async (req: Request<PostParams>, res) => {
    await deletePost(currentMember(res).accountId, req.params.postId, req.log);
    res.status(204).end();
  });

  return router;
}

/** /api/profiles/:memberId/posts : les publications d'un membre. */
export function createMemberPostsRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);
  router.get('/', async (req: Request<{ memberId: string }>, res) => {
    res.json(
      await listMemberPosts(currentMember(res).accountId, req.params.memberId, {
        before: typeof req.query['before'] === 'string' ? req.query['before'] : undefined,
        limit: Number(req.query['limit'] ?? 20),
      }),
    );
  });
  return router;
}
