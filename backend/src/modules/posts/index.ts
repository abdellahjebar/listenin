// Interface publique du module Publications : les autres modules n'importent que ce fichier (MAI-3).
import { mongoose } from '../../database.js';
import { PostModel } from './post.model.js';
import { postReactions, type PostReactions } from './reactions.js';

export { feedPosts, type PostFeedItem } from './posts.service.js';

export type PostCounter = 'likeCount' | 'commentCount';

/** L'auteur d'une publication, si elle existe : elle est visible de tous les membres (A36). */
export async function findPostAuthor(
  postId: mongoose.Types.ObjectId,
): Promise<mongoose.Types.ObjectId | null> {
  const post = await PostModel.findById(postId, { authorId: 1 }).lean();
  return post?.authorId ?? null;
}

/** Un de plus ou un de moins au compteur ; jamais sous zéro (ADR 0014, 0016). */
export async function adjustPostCount(
  postId: mongoose.Types.ObjectId,
  counter: PostCounter,
  delta: 1 | -1,
): Promise<void> {
  const filter =
    delta === 1
      ? { _id: postId }
      : // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
        { _id: postId, [counter]: mongoose.trusted({ $gt: 0 }) };
  await PostModel.updateOne(filter, { $inc: { [counter]: delta } });
}

/** Remet un compteur de chaque publication au nombre réel ; renvoie le nombre corrigé. */
export async function resetPostCounts(
  counter: PostCounter,
  counts: Map<string, number>,
): Promise<number> {
  const posts = await PostModel.find({}, { [counter]: 1 }).lean();
  const fixes = posts
    .map((post) => ({
      id: post._id,
      real: counts.get(post._id.toString()) ?? 0,
      was: post[counter] ?? 0,
    }))
    .filter((post) => post.real !== post.was);
  if (fixes.length > 0) {
    await PostModel.bulkWrite(
      fixes.map((fix) => ({
        updateOne: { filter: { _id: fix.id }, update: { $set: { [counter]: fix.real } } },
      })),
    );
  }
  return fixes.length;
}

/** Les Interactions fournissent les publications aimées par un membre (voir reactions.ts). */
export function usePostReactions(reactions: PostReactions): void {
  postReactions.current = reactions;
}

/** Les publications d'un membre et leurs likes, pour les chiffres de son profil. */
export async function memberPostStats(
  memberId: mongoose.Types.ObjectId,
): Promise<{ count: number; likes: number }> {
  const [stats] = await PostModel.aggregate<{ count: number; likes: number }>([
    { $match: { authorId: memberId } },
    { $group: { _id: null, count: { $sum: 1 }, likes: { $sum: '$likeCount' } } },
  ]);
  return { count: stats?.count ?? 0, likes: stats?.likes ?? 0 };
}

/** Le début de ces publications, pour la phrase d'une notification. */
export async function postExcerpts(ids: mongoose.Types.ObjectId[]): Promise<Map<string, string>> {
  const docs = await PostModel.find(
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    { _id: mongoose.trusted({ $in: ids }) },
    { body: 1 },
  ).lean();
  return new Map(docs.map((doc) => [doc._id.toString(), doc.body.slice(0, 80)]));
}
