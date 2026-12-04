import { describe, expect, it } from 'vitest';
import { applyDemoActivity } from '../../src/dev/demo-activity.js';
import { seedDemo, TEST_ACCOUNT } from '../../src/dev/seed-demo.js';
import { createLogger } from '../../src/logger.js';
import { AccountModel } from '../../src/modules/identity/account.model.js';
import { CommentModel } from '../../src/modules/interactions/comment.model.js';
import { ConversationModel } from '../../src/modules/messaging/conversation.model.js';
import { NotificationModel } from '../../src/modules/notifications/notification.model.js';
import { PostModel } from '../../src/modules/posts/post.model.js';
import { useTestDatabase } from '../helpers/database.js';

useTestDatabase();

const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'info' });

describe('activité de démonstration (npm run seed:demo-activity)', () => {
  it('ajoute publications, likes, commentaires et conversations par les services ; relancée, rien de plus', async () => {
    await seedDemo(logger);

    const first = await applyDemoActivity(logger);
    expect(first).toMatchObject({ musicians: 0, posts: 15, comments: 12, conversations: 7 });
    expect(first.likes).toBeGreaterThanOrEqual(20);

    const again = await applyDemoActivity(logger);
    expect(again).toEqual({ musicians: 0, posts: 0, likes: 0, comments: 0, conversations: 0 });
    expect(await PostModel.countDocuments()).toBe(15);
    expect(await CommentModel.countDocuments()).toBe(12);

    // Les publications sont datées dans le passé, pour un fil crédible.
    const old = await PostModel.findOne({ body: /^Quatuor à cordes/ });
    expect(Date.now() - old!.createdAt.getTime()).toBeGreaterThan(90 * 3600 * 1000);

    // Les statuts des conversations : acceptée, en attente, ignorée.
    expect(await ConversationModel.countDocuments({ status: 'accepted' })).toBe(3);
  }, 180_000);

  it('le compte de test reçoit (likes, commentaires, demandes) sans rien faire lui-même', async () => {
    await seedDemo(logger);
    await applyDemoActivity(logger);

    const test = await AccountModel.findOne({ email: TEST_ACCOUNT.email });
    const notifications = await NotificationModel.find({ recipientId: test!._id }).lean();
    expect(notifications.map((n) => n.type).sort()).toEqual(
      expect.arrayContaining(['comment', 'like', 'message_request']),
    );
    expect(await PostModel.countDocuments({ authorId: test!._id })).toBe(0);
  }, 180_000);

  it('une base sans les nouveaux musiciens : ils sont créés d’abord', async () => {
    await seedDemo(logger);
    await AccountModel.deleteOne({ email: 'yasmine.haddad@example.com' });

    const report = await applyDemoActivity(logger);

    expect(report.musicians).toBe(1);
    expect(await AccountModel.exists({ email: 'yasmine.haddad@example.com' })).not.toBeNull();
  }, 180_000);
});
