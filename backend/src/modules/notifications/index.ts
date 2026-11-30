// Interface publique du module Notifications. Aucun module n'en dépend : il s'abonne aux
// événements des Interactions, de la Messagerie, du Portfolio et des Publications (ADR 0019).
import { subscribe } from '../../events.js';
import {
  addToGroup,
  removeForTarget,
  removeFromGroup,
  removeGroup,
} from './notifications.service.js';

let wired = false;

export function wireNotifications(): void {
  if (wired) {
    return;
  }
  wired = true;

  subscribe('LikeAdded', (e) =>
    addToGroup({
      recipientId: e.ownerId,
      actorId: e.actorId,
      type: 'like',
      target: { type: e.targetType, id: e.targetId },
      groupKey: `like:${e.targetType}:${e.targetId.toString()}`,
    }),
  );
  subscribe('LikeRemoved', (e) =>
    removeFromGroup(e.ownerId, e.actorId, `like:${e.targetType}:${e.targetId.toString()}`),
  );
  subscribe('CommentAdded', (e) =>
    addToGroup({
      recipientId: e.ownerId,
      actorId: e.actorId,
      type: 'comment',
      target: { type: e.targetType, id: e.targetId },
      groupKey: `comment:${e.commentId.toString()}`,
      excerpt: e.excerpt,
    }),
  );
  subscribe('CommentDeleted', (e) => removeGroup(`comment:${e.commentId.toString()}`));
  subscribe('MessageRequested', (e) =>
    addToGroup({
      recipientId: e.recipientId,
      actorId: e.actorId,
      type: 'message_request',
      target: { type: 'conversation', id: e.conversationId },
      groupKey: `request:${e.conversationId.toString()}`,
      excerpt: e.excerpt,
    }),
  );
  // Une demande acceptée ou ignorée est traitée : sa notification disparaît.
  subscribe('RequestResolved', (e) =>
    removeGroup(`request:${e.conversationId.toString()}`, e.recipientId),
  );
  subscribe('ConversationAccepted', (e) =>
    addToGroup({
      recipientId: e.recipientId,
      actorId: e.actorId,
      type: 'request_accepted',
      target: { type: 'conversation', id: e.conversationId },
      groupKey: `accepted:${e.conversationId.toString()}`,
    }),
  );
  subscribe('TrackDeleted', ({ trackId }) => removeForTarget('track', trackId));
  subscribe('PostDeleted', ({ postId }) => removeForTarget('post', postId));
}
