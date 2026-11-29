import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { adjustCount, resetCounts } from '../portfolio/index.js';
import { findMusicians } from '../profile/index.js';
import { type CommentDocument, CommentModel } from './comment.model.js';
import { visibleTrack } from './visible-track.js';

export type CommentView = components['schemas']['Comment'];
export type CommentPage = components['schemas']['CommentPage'];

/**
 * Le commentaire tel que ce membre le voit. `canDelete` : son auteur, ou le propriétaire de la
 * piste (A26), pour que l'écran ne propose « Supprimer » qu'à bon escient.
 */
function toView(
  comment: CommentDocument,
  names: Map<string, string>,
  viewerId: mongoose.Types.ObjectId,
  trackOwnerId: mongoose.Types.ObjectId,
): CommentView {
  const authorId = comment.authorId.toString();
  return {
    id: comment._id.toString(),
    trackId: comment.trackId.toString(),
    author: { memberId: authorId, name: names.get(authorId) ?? '' },
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    canDelete: comment.authorId.equals(viewerId) || trackOwnerId.equals(viewerId),
  };
}

/** Les noms des auteurs, en une seule requête par l'interface du Profil (MAI-3). */
async function authorNames(comments: CommentDocument[]): Promise<Map<string, string>> {
  const ids = [...new Set(comments.map((comment) => comment.authorId.toString()))];
  const musicians = await findMusicians(ids.map((id) => new mongoose.Types.ObjectId(id)));
  return new Map([...musicians].map(([id, musician]) => [id, musician.name]));
}

/** Les commentaires d'une piste visible (A23, A25), les plus récents d'abord, par curseur. */
export async function listComments(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
  options: { before?: string; limit: number },
): Promise<CommentPage> {
  const track = await visibleTrack(viewerId, trackId);
  const found = await CommentModel.find({ trackId: track.id, ...afterCursor(options.before) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit);
  const names = await authorNames(page.items);
  return {
    items: page.items.map((comment) => toView(comment, names, viewerId, track.ownerId)),
    nextCursor: page.nextCursor,
  };
}

/** Commenter une piste visible (A24) ; le compteur suit (ADR 0014). */
export async function addComment(
  authorId: mongoose.Types.ObjectId,
  trackId: string,
  body: string,
): Promise<CommentView> {
  const track = await visibleTrack(authorId, trackId);
  const comment = await CommentModel.create({ trackId: track.id, authorId, body: body.trim() });
  await adjustCount(track.id, 'commentCount', 1);
  const names = await authorNames([comment]);
  return toView(comment.toObject(), names, authorId, track.ownerId);
}

/**
 * Supprimer un commentaire (A26) : son auteur ou le propriétaire de la piste. Pour tout autre
 * membre, 404, comme pour un commentaire qui n'existe pas (AUTHORIZATION.md).
 */
export async function deleteComment(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
  commentId: string,
): Promise<void> {
  const track = await visibleTrack(viewerId, trackId);
  const filter: Record<string, unknown> = {
    _id: new mongoose.Types.ObjectId(commentId),
    trackId: track.id,
  };
  if (!track.ownerId.equals(viewerId)) {
    filter['authorId'] = viewerId;
  }
  const { deletedCount } = await CommentModel.deleteOne(filter);
  if (deletedCount !== 1) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  await adjustCount(track.id, 'commentCount', -1);
}

/** Les commentaires d'une piste supprimée disparaissent avec elle (invariant 10). */
export async function deleteTrackComments(trackId: mongoose.Types.ObjectId): Promise<void> {
  await CommentModel.deleteMany({ trackId });
}

/** Recomptage des commentaires (ADR 0014) ; renvoie le nombre de pistes corrigées. */
export async function recountComments(): Promise<number> {
  const counts = await CommentModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $group: { _id: '$trackId', count: { $sum: 1 } } },
  ]);
  return resetCounts(
    'commentCount',
    new Map(counts.map((entry) => [entry._id.toString(), entry.count])),
  );
}
