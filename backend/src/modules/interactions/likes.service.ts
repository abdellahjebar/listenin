import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { adjustLikeCount, findVisibleTrackOwner, resetLikeCounts } from '../portfolio/index.js';
import { LikeModel } from './like.model.js';

const DUPLICATE_KEY = 11000;

const notFound = () => new ApiError(404, 'NotFound', 'Ressource inconnue');

/** On n'aime qu'une piste que l'on peut voir (A21) ; sinon 404, sans révéler qu'elle existe (A22). */
async function visibleTrack(
  memberId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<mongoose.Types.ObjectId> {
  const id = new mongoose.Types.ObjectId(trackId);
  if (!(await findVisibleTrackOwner(memberId, id))) {
    throw notFound();
  }
  return id;
}

/**
 * Aimer une piste. Le like d'abord, puis le compteur, seulement si le like est nouveau : un
 * deuxième « j'aime », même simultané, ne compte pas deux fois (invariant 9, ADR 0014).
 */
export async function likeTrack(memberId: mongoose.Types.ObjectId, trackId: string): Promise<void> {
  const id = await visibleTrack(memberId, trackId);
  try {
    await LikeModel.create({ trackId: id, memberId });
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE_KEY) {
      return;
    }
    throw error;
  }
  await adjustLikeCount(id, 1);
}

/** Retirer son like ; le compteur ne baisse que si un like a vraiment été retiré. */
export async function unlikeTrack(
  memberId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<void> {
  const id = await visibleTrack(memberId, trackId);
  const { deletedCount } = await LikeModel.deleteOne({ trackId: id, memberId });
  if (deletedCount === 1) {
    await adjustLikeCount(id, -1);
  }
}

/** Parmi ces pistes, celles que ce membre aime : une seule requête par page (ADR 0014). */
export async function likedBy(
  memberId: mongoose.Types.ObjectId,
  trackIds: string[],
): Promise<Set<string>> {
  const likes = await LikeModel.find(
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    {
      memberId,
      trackId: mongoose.trusted({ $in: trackIds.map((id) => new mongoose.Types.ObjectId(id)) }),
    },
    { trackId: 1 },
  ).lean();
  return new Set(likes.map((like) => like.trackId.toString()));
}

/** Les likes d'une piste supprimée disparaissent avec elle (invariant 10). */
export async function deleteTrackLikes(trackId: mongoose.Types.ObjectId): Promise<void> {
  await LikeModel.deleteMany({ trackId });
}

/**
 * Recomptage (ADR 0014) : chaque compteur reprend le nombre réel de likes. Corrige l'écart
 * laissé par une panne entre l'écriture du like et celle du compteur.
 */
export async function recountLikes(): Promise<number> {
  const counts = await LikeModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    { $group: { _id: '$trackId', count: { $sum: 1 } } },
  ]);
  return resetLikeCounts(new Map(counts.map((entry) => [entry._id.toString(), entry.count])));
}
