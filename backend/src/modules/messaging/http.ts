// Routes HTTP du module Messagerie (ADR 0015), montées par app.ts. Paramètres et corps déjà
// vérifiés par le contrat.
import { Router, type Request } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { blockMember, listBlocks, unblockMember } from './blocks.service.js';
import {
  acceptConversation,
  type Box,
  countUnread,
  findConversationWith,
  getConversation,
  ignoreConversation,
  listConversations,
  listMessages,
  markRead,
  sendMessage,
  writeToMember,
} from './conversations.service.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type ConversationParams = { conversationId: string };

const byMember = (req: Request) => (req.res ? currentMember(req.res).accountId.toString() : '');
const cursorOf = (req: Request) => ({
  before: typeof req.query['before'] === 'string' ? req.query['before'] : undefined,
  limit: Number(req.query['limit'] ?? 20),
});

/** /api/conversations (story 16). */
export function createConversationsRouter(): Router {
  const router = Router();
  router.use(requireSession);

  // 30 messages par minute et par membre, toutes conversations confondues (ADR 0015) : une
  // seule limite partagée par les deux routes d'écriture.
  const messagesPerMinute = limitRequests({ limit: 30, windowMs: MINUTE_MS, keyBy: byMember });

  router.get('/', async (req, res) => {
    const box = (typeof req.query['box'] === 'string' ? req.query['box'] : 'inbox') as Box;
    res.json(await listConversations(currentMember(res).accountId, { box, ...cursorOf(req) }));
  });

  router.post(
    '/',
    // 20 premiers messages par jour et par membre : contre la prospection en masse (ADR 0015).
    limitRequests({ limit: 20, windowMs: DAY_MS, keyBy: byMember }),
    messagesPerMinute,
    async (req, res) => {
      const { memberId, body } = req.body as { memberId: string; body: string };
      res.status(201).json(await writeToMember(currentMember(res).accountId, memberId, body));
    },
  );

  // Avant « /:conversationId », qui sinon prendrait « unread » pour un identifiant.
  router.get('/unread', async (_req, res) => {
    res.json(await countUnread(currentMember(res).accountId));
  });

  router.get('/:conversationId', async (req: Request<ConversationParams>, res) => {
    res.json(await getConversation(currentMember(res).accountId, req.params.conversationId));
  });

  router.get('/:conversationId/messages', async (req: Request<ConversationParams>, res) => {
    res.json(
      await listMessages(currentMember(res).accountId, req.params.conversationId, cursorOf(req)),
    );
  });

  router.post(
    '/:conversationId/messages',
    messagesPerMinute,
    async (req: Request<ConversationParams>, res) => {
      const { body } = req.body as { body: string };
      res
        .status(201)
        .json(await sendMessage(currentMember(res).accountId, req.params.conversationId, body));
    },
  );

  router.post('/:conversationId/accept', async (req: Request<ConversationParams>, res) => {
    await acceptConversation(currentMember(res).accountId, req.params.conversationId);
    res.status(204).end();
  });

  router.post('/:conversationId/ignore', async (req: Request<ConversationParams>, res) => {
    await ignoreConversation(currentMember(res).accountId, req.params.conversationId);
    res.status(204).end();
  });

  router.post('/:conversationId/read', async (req: Request<ConversationParams>, res) => {
    await markRead(currentMember(res).accountId, req.params.conversationId);
    res.status(204).end();
  });

  return router;
}

/** /api/profiles/:memberId/conversation : ma conversation avec ce membre. */
export function createMemberConversationRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);
  router.get('/', async (req: Request<{ memberId: string }>, res) => {
    res.json(await findConversationWith(currentMember(res).accountId, req.params.memberId));
  });
  return router;
}

/** /api/blocks (story 16). */
export function createBlocksRouter(): Router {
  const router = Router();
  router.use(requireSession);

  router.get('/', async (_req, res) => {
    res.json(await listBlocks(currentMember(res).accountId));
  });

  router.put('/:memberId', async (req: Request<{ memberId: string }>, res) => {
    await blockMember(currentMember(res).accountId, req.params.memberId);
    res.status(204).end();
  });

  router.delete('/:memberId', async (req: Request<{ memberId: string }>, res) => {
    await unblockMember(currentMember(res).accountId, req.params.memberId);
    res.status(204).end();
  });

  return router;
}
