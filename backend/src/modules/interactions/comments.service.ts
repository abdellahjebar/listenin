import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { ApiError } from '../../middleware/errors.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { findMusicians, type MusicianSummary } from '../profile/index.js';
import { type CommentDocument, CommentModel } from './comment.model.js';
import {
  adjustTargetCount,
  resetTargetCounts,
  TARGET_TYPES,
  type TargetType,
  visibleTarget,
} from './targets.js';

export type CommentView = components['schemas']['Comment'];
export type CommentPage = components['schemas']['CommentPage'];

/**
 * Le commentaire tel que ce membre le voit. `canDelete` : son auteur, ou le propriétaire de la
 * piste ou de la publication (A26, A38), pour que l'écran ne propose « Supprimer » qu'à bon escient.
 */
function toView(
  comment: CommentDocument,
  authors: Map<string, MusicianSummary>,
  viewerId: mongoose.Types.ObjectId,
  targetOwnerId: mongoose.Types.ObjectId,
): CommentView {
  const authorId = comment.authorId.toString();
  return {
    id: comment._id.toString(),
    target: { type: comment.targetType, id: comment.targetId.toString() },
    author: {
      memberId: authorId,
      name: authors.get(authorId)?.name ?? '',
      photoVersion: authors.get(authorId)?.photoVersion ?? null,
    },
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    canDelete: comment.authorId.equals(viewerId) || targetOwnerId.equals(viewerId),
  };
}

/** Les auteurs (nom, photo), en une seule requête par l'interface du Profil (MAI-3). */
async function authorNames(comments: CommentDocument[]): Promise<Map<string, MusicianSummary>> {
  const ids = [...new Set(comments.map((comment) => comment.authorId.toString()))];
  return findMusicians(ids.map((id) => new mongoose.Types.ObjectId(id)));
}

/** Les commentaires d'un contenu visible (A23, A25, A38), les plus récents d'abord. */
export async function listComments(
  viewerId: mongoose.Types.ObjectId,
  type: TargetType,
  targetId: string,
  options: { before?: string; limit: number },
): Promise<CommentPage> {
  const target = await visibleTarget(viewerId, type, targetId);
  const found = await CommentModel.find({
    targetType: type,
    targetId: target.id,
    ...afterCursor(options.before),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit);
  const names = await authorNames(page.items);
  return {
    items: page.items.map((comment) => toView(comment, names, viewerId, target.ownerId)),
    nextCursor: page.nextCursor,
  };
}

/** Commenter un contenu visible (A24, A38) ; le compteur suit (ADR 0014). */
export async function addComment(
  authorId: mongoose.Types.ObjectId,
  type: TargetType,
  targetId: string,
  body: string,
): Promise<CommentView> {
  const target = await visibleTarget(authorId, type, targetId);
  const comment = await CommentModel.create({
    targetType: type,
    targetId: target.id,
    authorId,
    body: body.trim(),
  });
  await adjustTargetCount(target, 'commentCount', 1);
  await publish('CommentAdded', {
    targetType: type,
    targetId: target.id,
    ownerId: target.ownerId,
    actorId: authorId,
    commentId: comment._id,
    excerpt: comment.body.slice(0, 140),
  });
  const names = await authorNames([comment]);
  return toView(comment.toObject(), names, authorId, target.ownerId);
}

/**
 * Supprimer un commentaire (A26) : son auteur ou le propriétaire de la piste. Pour tout autre
 * membre, 404, comme pour un commentaire qui n'existe pas (AUTHORIZATION.md).
 */
export async function deleteComment(
  viewerId: mongoose.Types.ObjectId,
  type: TargetType,
  targetId: string,
  commentId: string,
): Promise<void> {
  const target = await visibleTarget(viewerId, type, targetId);
  const filter: Record<string, unknown> = {
    _id: new mongoose.Types.ObjectId(commentId),
    targetType: type,
    targetId: target.id,
  };
  if (!target.ownerId.equals(viewerId)) {
    filter['authorId'] = viewerId;
  }
  const { deletedCount } = await CommentModel.deleteOne(filter);
  if (deletedCount !== 1) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  await adjustTargetCount(target, 'commentCount', -1);
  await publish('CommentDeleted', { commentId: filter['_id'] as mongoose.Types.ObjectId });
}

/** Les commentaires d'un contenu supprimé disparaissent avec lui (invariants 10 et 15). */
export async function deleteTargetComments(
  type: TargetType,
  targetId: mongoose.Types.ObjectId,
): Promise<void> {
  await CommentModel.deleteMany({ targetType: type, targetId });
}

/** Recomptage des commentaires (ADR 0014) ; renvoie le nombre de contenus corrigés. */
export async function recountComments(): Promise<number> {
  let fixed = 0;
  for (const type of TARGET_TYPES) {
    const counts = await CommentModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { targetType: type } },
      { $group: { _id: '$targetId', count: { $sum: 1 } } },
    ]);
    fixed += await resetTargetCounts(
      type,
      'commentCount',
      new Map(counts.map((entry) => [entry._id.toString(), entry.count])),
    );
  }
  return fixed;
}
