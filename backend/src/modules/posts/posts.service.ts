import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { ApiError } from '../../middleware/errors.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { findMusicians, findProfileName } from '../profile/index.js';
import { type PostDocument, PostModel } from './post.model.js';
import { postReactions } from './reactions.js';

export type PostView = components['schemas']['Post'];
export type PostPage = components['schemas']['PostPage'];
type Musician = components['schemas']['Musician'];
type MemberId = mongoose.Types.ObjectId;

const notFound = () => new ApiError(404, 'NotFound', 'Ressource inconnue');

function toView(post: PostDocument): PostView {
  return {
    id: post._id.toString(),
    memberId: post.authorId.toString(),
    body: post.body,
    createdAt: post.createdAt.toISOString(),
    editedAt: post.editedAt ? post.editedAt.toISOString() : null,
    likeCount: post.likeCount ?? 0,
    likedByMe: false,
    commentCount: post.commentCount ?? 0,
  };
}

/** Les publications telles que ce membre les voit : `likedByMe` en une seule requête. */
async function forViewer(viewerId: MemberId, posts: PostDocument[]): Promise<PostView[]> {
  if (posts.length === 0) {
    return [];
  }
  const liked = await postReactions.current.likedBy(
    viewerId,
    posts.map((post) => post._id.toString()),
  );
  return posts.map((post) => ({ ...toView(post), likedByMe: liked.has(post._id.toString()) }));
}

/** Publier un texte (A35) ; visible de tous les membres. */
export async function createPost(authorId: MemberId, body: string): Promise<PostView> {
  const post = await PostModel.create({ authorId, body: body.trim() });
  return toView(post.toObject());
}

/** Une publication, visible de tous les membres (A36). */
export async function getPost(viewerId: MemberId, postId: string): Promise<PostView> {
  const post = await PostModel.findById(new mongoose.Types.ObjectId(postId)).lean();
  if (!post) {
    throw notFound();
  }
  const [view] = await forViewer(viewerId, [post]);
  return view!;
}

/** Modifier une de mes publications (A37) ; celle d'un autre : 404. */
export async function updatePost(
  authorId: MemberId,
  postId: string,
  body: string,
): Promise<PostView> {
  const post = await PostModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(postId), authorId },
    { $set: { body: body.trim(), editedAt: new Date() } },
    { returnDocument: 'after', runValidators: true, lean: true },
  );
  if (!post) {
    throw notFound();
  }
  const [view] = await forViewer(authorId, [post]);
  return view!;
}

/**
 * Supprimer une de mes publications (A37) ; celle d'un autre : 404. Les Interactions retirent
 * ses likes et commentaires (PostDeleted, invariant 15).
 */
export async function deletePost(
  authorId: MemberId,
  postId: string,
  log: Parameters<typeof publish>[2],
): Promise<void> {
  const post = await PostModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(postId),
    authorId,
  }).lean();
  if (!post) {
    throw notFound();
  }
  await publish('PostDeleted', { postId: post._id }, log);
}

/** Les publications d'un membre, les plus récentes d'abord, par curseur. Inconnu : 404. */
export async function listMemberPosts(
  viewerId: MemberId,
  memberId: string,
  options: { before?: string; limit: number },
): Promise<PostPage> {
  const authorId = new mongoose.Types.ObjectId(memberId);
  if ((await findProfileName(authorId)) === null) {
    throw notFound();
  }
  const found = await PostModel.find({ authorId, ...afterCursor(options.before) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit);
  return { items: await forViewer(viewerId, page.items), nextCursor: page.nextCursor };
}

export interface PostFeedItem {
  kind: 'post';
  post: PostView;
  musician: Musician;
}

/**
 * Les publications du fil « Découvrir » après ce curseur (ADR 0016), avec leur auteur lu par
 * l'interface du Profil. Le fil les fusionne avec les pistes.
 */
export async function feedPosts(
  viewerId: MemberId,
  options: { before?: string; limit: number },
): Promise<PostFeedItem[]> {
  const posts = await PostModel.find(afterCursor(options.before))
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit)
    .lean();
  const [views, musicians] = await Promise.all([
    forViewer(viewerId, posts),
    findMusicians(
      [...new Set(posts.map((post) => post.authorId.toString()))].map(
        (id) => new mongoose.Types.ObjectId(id),
      ),
    ),
  ]);
  return views.map((post) => {
    const musician = musicians.get(post.memberId);
    return {
      kind: 'post',
      post,
      musician: {
        memberId: post.memberId,
        name: musician?.name ?? '',
        photoVersion: musician?.photoVersion ?? null,
        city: musician?.city ?? '',
        instruments: (musician?.instruments ?? []) as Musician['instruments'],
        genres: (musician?.genres ?? []) as Musician['genres'],
      },
    };
  });
}
