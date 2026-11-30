import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { liveEvents } from '../../live/events-hub.js';
import { ApiError } from '../../middleware/errors.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { hasBlocked } from '../messaging/index.js';
import { trackTitles } from '../portfolio/index.js';
import { postExcerpts } from '../posts/index.js';
import { findMusicians } from '../profile/index.js';
import {
  MAX_ACTORS,
  type NotificationDocument,
  NotificationModel,
  type NotificationTargetType,
  type NotificationType,
  RETENTION_MS,
} from './notification.model.js';

export type NotificationView = components['schemas']['Notification'];
export type NotificationPage = components['schemas']['NotificationPage'];
type MemberId = mongoose.Types.ObjectId;

const DUPLICATE_KEY = 11000;
const expiry = (now: Date) => new Date(now.getTime() + RETENTION_MS);

/** Jamais pour soi, jamais d'un membre que le destinataire a bloqué (invariant 16). */
async function shouldNotify(recipientId: MemberId, actorId: MemberId): Promise<boolean> {
  return !recipientId.equals(actorId) && !(await hasBlocked(recipientId, actorId));
}

/** Le nouveau nombre de non vues, poussé sur le flux du destinataire (F9). */
async function announce(recipientId: MemberId): Promise<void> {
  liveEvents.current.sendTo(recipientId.toString(), 'notification', {
    unseen: await countUnseen(recipientId),
  });
}

/**
 * Ajoute un membre à un groupe (les likes d'un contenu), ou crée le groupe : le plus récent en
 * tête, le groupe redevient non vu et non lu, et sa conservation repart (ADR 0019).
 */
export async function addToGroup(input: {
  recipientId: MemberId;
  actorId: MemberId;
  type: NotificationType;
  target: { type: NotificationTargetType; id: MemberId };
  groupKey: string;
  excerpt?: string;
}): Promise<void> {
  if (!(await shouldNotify(input.recipientId, input.actorId))) {
    return;
  }
  const now = new Date();
  const update = {
    $setOnInsert: { type: input.type, target: input.target },
    $push: { actors: { $each: [input.actorId], $position: 0, $slice: MAX_ACTORS } },
    $inc: { actorCount: 1 },
    $set: {
      excerpt: input.excerpt ?? '',
      updatedAt: now,
      seenAt: null,
      readAt: null,
      expiresAt: expiry(now),
    },
  };
  const filter = { recipientId: input.recipientId, groupKey: input.groupKey };
  try {
    await NotificationModel.updateOne(filter, update, { upsert: true });
  } catch (error) {
    // Deux premiers likes simultanés : l'autre a créé le groupe, on s'y ajoute.
    if ((error as { code?: number }).code !== DUPLICATE_KEY) {
      throw error;
    }
    await NotificationModel.updateOne(filter, update);
  }
  await announce(input.recipientId);
}

/** Retire un membre d'un groupe (like retiré) ; un groupe vide disparaît. */
export async function removeFromGroup(
  recipientId: MemberId,
  actorId: MemberId,
  groupKey: string,
): Promise<void> {
  const filter = { recipientId, groupKey };
  await NotificationModel.updateOne(filter, {
    $pull: { actors: actorId },
    $inc: { actorCount: -1 },
  });
  // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
  await NotificationModel.deleteOne({ ...filter, actorCount: mongoose.trusted({ $lte: 0 }) });
  await announce(recipientId);
}

/** Supprime les notifications d'un groupe (commentaire supprimé, demande traitée). */
export async function removeGroup(groupKey: string, recipientId?: MemberId): Promise<void> {
  await NotificationModel.deleteMany(recipientId ? { recipientId, groupKey } : { groupKey });
}

/** Supprime les notifications d'un contenu supprimé. */
export async function removeForTarget(type: NotificationTargetType, id: MemberId): Promise<void> {
  await NotificationModel.deleteMany({ 'target.type': type, 'target.id': id });
}

export async function countUnseen(recipientId: MemberId): Promise<number> {
  return NotificationModel.countDocuments({ recipientId, seenAt: null });
}

/** Les notifications telles que le destinataire les voit : noms et titres en une requête chacun. */
async function toViews(notifications: NotificationDocument[]): Promise<NotificationView[]> {
  const actorIds = [...new Set(notifications.flatMap((n) => n.actors.map(String)))].map(
    (id) => new mongoose.Types.ObjectId(id),
  );
  const ids = (type: NotificationTargetType) =>
    notifications.filter((n) => n.target.type === type).map((n) => n.target.id);
  const [musicians, tracks, posts] = await Promise.all([
    findMusicians(actorIds),
    trackTitles(ids('track')),
    postExcerpts(ids('post')),
  ]);
  return notifications.map((n) => {
    const id = n.target.id.toString();
    return {
      id: n._id.toString(),
      type: n.type,
      target: { type: n.target.type, id },
      targetTitle:
        n.target.type === 'track'
          ? (tracks.get(id) ?? null)
          : n.target.type === 'post'
            ? (posts.get(id) ?? null)
            : null,
      actors: n.actors.map((actor) => ({
        memberId: actor.toString(),
        name: musicians.get(actor.toString())?.name ?? '',
        photoVersion: musicians.get(actor.toString())?.photoVersion ?? null,
      })),
      actorCount: n.actorCount,
      excerpt: n.excerpt,
      updatedAt: n.updatedAt.toISOString(),
      seen: n.seenAt !== null,
      read: n.readAt !== null,
    };
  });
}

/** Mes notifications, la plus récente d'abord, par curseur ; les non lues seulement si demandé. */
export async function listNotifications(
  recipientId: MemberId,
  options: { unreadOnly: boolean; before?: string; limit: number },
): Promise<NotificationPage> {
  const found = await NotificationModel.find({
    recipientId,
    ...(options.unreadOnly ? { readAt: null } : {}),
    ...afterCursor(options.before, 'updatedAt'),
  })
    .sort({ updatedAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit, (n) => n.updatedAt);
  return { items: await toViews(page.items), nextCursor: page.nextCursor };
}

/** Ouvrir le panneau : tout devient vu, le badge se vide (ADR 0019). */
export async function markAllSeen(recipientId: MemberId): Promise<void> {
  await NotificationModel.updateMany(
    { recipientId, seenAt: null },
    { $set: { seenAt: new Date() } },
  );
  await announce(recipientId);
}

/** Une de mes notifications lue (et vue) ; celle d'un autre : 404 (A41). */
export async function markRead(recipientId: MemberId, notificationId: string): Promise<void> {
  const now = new Date();
  const filter = { _id: new mongoose.Types.ObjectId(notificationId), recipientId };
  const notification = await NotificationModel.findOneAndUpdate(filter, {
    $set: { readAt: now },
  }).lean();
  if (!notification) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  await NotificationModel.updateOne({ ...filter, seenAt: null }, { $set: { seenAt: now } });
  await announce(recipientId);
}

/** Tout marquer comme lu (et vu). */
export async function markAllRead(recipientId: MemberId): Promise<void> {
  const now = new Date();
  await NotificationModel.updateMany({ recipientId, readAt: null }, { $set: { readAt: now } });
  await NotificationModel.updateMany({ recipientId, seenAt: null }, { $set: { seenAt: now } });
  await announce(recipientId);
}
