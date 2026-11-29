// Interface publique du module Portfolio : les autres modules n'importent que ce fichier (MAI-3).
import { mongoose } from '../../database.js';
import { trackReactions, type TrackReactions } from './reactions.js';
import { TrackModel } from './track.model.js';

/** Le propriétaire d'une piste que ce membre peut voir (A13, A14), ou null. */
export async function findVisibleTrackOwner(
  viewerId: mongoose.Types.ObjectId,
  trackId: mongoose.Types.ObjectId,
): Promise<mongoose.Types.ObjectId | null> {
  const track = await TrackModel.findById(trackId, { ownerId: 1, visibility: 1 }).lean();
  if (!track || (!track.ownerId.equals(viewerId) && track.visibility !== 'members')) {
    return null;
  }
  return track.ownerId;
}

/**
 * Ajoute un like au compteur de la piste, ou en retire un (ADR 0014). Opération atomique ; le
 * compteur ne descend jamais sous zéro.
 */
export async function adjustLikeCount(
  trackId: mongoose.Types.ObjectId,
  delta: 1 | -1,
): Promise<void> {
  const filter =
    delta === 1
      ? { _id: trackId }
      : // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
        { _id: trackId, likeCount: mongoose.trusted({ $gt: 0 }) };
  await TrackModel.updateOne(filter, { $inc: { likeCount: delta } });
}

/**
 * Remet chaque compteur au nombre réel de likes (ADR 0014) ; une piste absente de la liste n'en
 * a aucun. Renvoie le nombre de pistes corrigées.
 */
export async function resetLikeCounts(counts: Map<string, number>): Promise<number> {
  const tracks = await TrackModel.find({}, { likeCount: 1 }).lean();
  const fixes = tracks
    .map((track) => ({
      id: track._id,
      real: counts.get(track._id.toString()) ?? 0,
      was: track.likeCount ?? 0,
    }))
    .filter((track) => track.real !== track.was);
  if (fixes.length > 0) {
    await TrackModel.bulkWrite(
      fixes.map((fix) => ({
        updateOne: { filter: { _id: fix.id }, update: { $set: { likeCount: fix.real } } },
      })),
    );
  }
  return fixes.length;
}

/** Les Interactions fournissent les pistes aimées par un membre (voir reactions.ts). */
export function useTrackReactions(reactions: TrackReactions): void {
  trackReactions.current = reactions;
}
