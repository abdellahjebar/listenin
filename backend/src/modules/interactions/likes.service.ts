import { mongoose } from '../../database.js';
import { adjustCount, resetCounts } from '../portfolio/index.js';
import { LikeModel } from './like.model.js';
import { visibleTrack } from './visible-track.js';

const DUPLICATE_KEY = 11000;

/**
 * Aimer une piste. Le like d'abord, puis le compteur, seulement si le like est nouveau : un
 * deuxième « j'aime », même simultané, ne compte pas deux fois (invariant 9, ADR 0014).
 */
export async function likeTrack(memberId: mongoose.Types.ObjectId, trackId: string): Promise<void> {
  const { id } = await visibleTrack(memberId, trackId);
  try {
    await LikeModel.create({ trackId: id, memberId });
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE_KEY) {
      return;
    }
    throw error;
  }
  await adjustCount(id, 'likeCount', 1);
}

/** Retirer son like ; le compteur ne baisse que si un like a vraiment été retiré. */
export async function unlikeTrack(
  memberId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<void> {
  const { id } = await visibleTrack(memberId, trackId);
  const { deletedCount } = await LikeModel.deleteOne({ trackId: id, memberId });
  if (deletedCount === 1) {
    await adjustCount(id, 'likeCount', -1);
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
  return resetCounts(
    'likeCount',
    new Map(counts.map((entry) => [entry._id.toString(), entry.count])),
  );
}
