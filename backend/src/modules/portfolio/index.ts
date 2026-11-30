// Interface publique du module Portfolio : les autres modules n'importent que ce fichier (MAI-3).
import { mongoose } from '../../database.js';
import { trackReactions, type TrackReactions } from './reactions.js';
import { TrackModel } from './track.model.js';

export { feedTracks, type TrackFeedItem } from './discover.service.js';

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

/** Les compteurs d'une piste tenus par les Interactions (ADR 0014). */
export type TrackCounter = 'likeCount' | 'commentCount';

/**
 * Ajoute un au compteur de la piste, ou en retire un (ADR 0014). Opération atomique ; un
 * compteur ne descend jamais sous zéro.
 */
export async function adjustCount(
  trackId: mongoose.Types.ObjectId,
  counter: TrackCounter,
  delta: 1 | -1,
): Promise<void> {
  const filter =
    delta === 1
      ? { _id: trackId }
      : // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
        { _id: trackId, [counter]: mongoose.trusted({ $gt: 0 }) };
  await TrackModel.updateOne(filter, { $inc: { [counter]: delta } });
}

/**
 * Remet un compteur de chaque piste au nombre réel (ADR 0014) ; une piste absente de la liste
 * est à zéro. Renvoie le nombre de pistes corrigées.
 */
export async function resetCounts(
  counter: TrackCounter,
  counts: Map<string, number>,
): Promise<number> {
  const tracks = await TrackModel.find({}, { [counter]: 1 }).lean();
  const fixes = tracks
    .map((track) => ({
      id: track._id,
      real: counts.get(track._id.toString()) ?? 0,
      was: track[counter] ?? 0,
    }))
    .filter((track) => track.real !== track.was);
  if (fixes.length > 0) {
    await TrackModel.bulkWrite(
      fixes.map((fix) => ({
        updateOne: { filter: { _id: fix.id }, update: { $set: { [counter]: fix.real } } },
      })),
    );
  }
  return fixes.length;
}

/** Les Interactions fournissent les pistes aimées par un membre (voir reactions.ts). */
export function useTrackReactions(reactions: TrackReactions): void {
  trackReactions.current = reactions;
}

/**
 * Les pistes *membres* d'un musicien et leurs likes, pour les chiffres de son profil. Jamais les
 * privées ni leur nombre (F1).
 */
export async function memberTrackStats(
  memberId: mongoose.Types.ObjectId,
): Promise<{ count: number; likes: number }> {
  const [stats] = await TrackModel.aggregate<{ count: number; likes: number }>([
    { $match: { ownerId: memberId, visibility: 'members' } },
    { $group: { _id: null, count: { $sum: 1 }, likes: { $sum: '$likeCount' } } },
  ]);
  return { count: stats?.count ?? 0, likes: stats?.likes ?? 0 };
}

/** Les titres de ces pistes, pour la phrase d'une notification (« votre morceau « … » »). */
export async function trackTitles(ids: mongoose.Types.ObjectId[]): Promise<Map<string, string>> {
  const docs = await TrackModel.find(
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    { _id: mongoose.trusted({ $in: ids }) },
    { title: 1 },
  ).lean();
  return new Map(docs.map((doc) => [doc._id.toString(), doc.title.slice(0, 80)]));
}
