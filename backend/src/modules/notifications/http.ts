// Routes HTTP du module Notifications (ADR 0019), montées par app.ts sous /api/notifications.
import { Router, type Request } from 'express';
import { currentMember, requireSession } from '../identity/index.js';
import {
  countUnseen,
  listNotifications,
  markAllRead,
  markAllSeen,
  markRead,
} from './notifications.service.js';

export function createNotificationsRouter(): Router {
  const router = Router();
  router.use(requireSession);

  router.get('/', async (req, res) => {
    res.json(
      await listNotifications(currentMember(res).accountId, {
        unreadOnly: req.query['filter'] === 'unread',
        before: typeof req.query['before'] === 'string' ? req.query['before'] : undefined,
        limit: Number(req.query['limit'] ?? 20),
      }),
    );
  });

  router.get('/unseen', async (_req, res) => {
    res.json({ count: await countUnseen(currentMember(res).accountId) });
  });

  router.post('/seen', async (_req, res) => {
    await markAllSeen(currentMember(res).accountId);
    res.status(204).end();
  });

  router.post('/read-all', async (_req, res) => {
    await markAllRead(currentMember(res).accountId);
    res.status(204).end();
  });

  router.post('/:notificationId/read', async (req: Request<{ notificationId: string }>, res) => {
    await markRead(currentMember(res).accountId, req.params.notificationId);
    res.status(204).end();
  });

  return router;
}
