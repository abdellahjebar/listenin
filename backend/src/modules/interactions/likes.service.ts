import { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { LikeModel } from './like.model.js';
import {
  adjustTargetCount,
  resetTargetCounts,
  TARGET_TYPES,
  type TargetType,
  visibleTarget,
} from './targets.js';

const DUPLICATE_KEY = 11000;

/**
 * Aimer une piste ou une publication. Le like d'abord, puis le compteur, seulement si le like
 * est nouveau : un deuxième « j'aime », même simultané, ne compte pas deux fois (invariant 9,
 * ADR 0014).
 */
export async function like(
  memberId: mongoose.Types.ObjectId,
  type: TargetType,
  targetId: string,
): Promise<void> {
  const target = await visibleTarget(memberId, type, targetId);
  try {
    await LikeModel.create({ targetType: type, targetId: target.id, memberId });
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE_KEY) {
      return;
    }
    throw error;
  }
  await adjustTargetCount(target, 'likeCount', 1);
  await publish('LikeAdded', {
    targetType: type,
    targetId: target.id,
    ownerId: target.ownerId,
    actorId: memberId,
  });
}

/** Retirer son like ; le compteur ne baisse que si un like a vraiment été retiré. */
export async function unlike(
  memberId: mongoose.Types.ObjectId,
  type: TargetType,
  targetId: string,
): Promise<void> {
  const target = await visibleTarget(memberId, type, targetId);
  const { deletedCount } = await LikeModel.deleteOne({
    targetType: type,
    targetId: target.id,
    memberId,
  });
  if (deletedCount === 1) {
    await adjustTargetCount(target, 'likeCount', -1);
    await publish('LikeRemoved', {
      targetType: type,
      targetId: target.id,
      ownerId: target.ownerId,
      actorId: memberId,
    });
  }
}

/** Parmi ces contenus, ceux que ce membre aime : une seule requête par page (ADR 0014). */
export async function likedBy(
  memberId: mongoose.Types.ObjectId,
  type: TargetType,
  targetIds: string[],
): Promise<Set<string>> {
  const likes = await LikeModel.find(
    {
      memberId,
      targetType: type,
      // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
      targetId: mongoose.trusted({
        $in: targetIds.map((id) => new mongoose.Types.ObjectId(id)),
      }),
    },
    { targetId: 1 },
  ).lean();
  return new Set(likes.map((like) => like.targetId.toString()));
}

/** Les likes d'un contenu supprimé disparaissent avec lui (invariants 10 et 15). */
export async function deleteTargetLikes(
  type: TargetType,
  targetId: mongoose.Types.ObjectId,
): Promise<void> {
  await LikeModel.deleteMany({ targetType: type, targetId });
}

/** Recomptage des likes (ADR 0014) ; renvoie le nombre de contenus corrigés. */
export async function recountLikes(): Promise<number> {
  let fixed = 0;
  for (const type of TARGET_TYPES) {
    const counts = await LikeModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { targetType: type } },
      { $group: { _id: '$targetId', count: { $sum: 1 } } },
    ]);
    fixed += await resetTargetCounts(
      type,
      'likeCount',
      new Map(counts.map((entry) => [entry._id.toString(), entry.count])),
    );
  }
  return fixed;
}
