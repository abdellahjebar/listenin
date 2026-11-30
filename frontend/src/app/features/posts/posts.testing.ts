import type { Post } from '../../core/api/posts-api';

export const AUTHOR = {
  memberId: '76543210fedcba9876543210',
  name: 'Max Roach',
  photoVersion: null,
};
export const ME = {
  id: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  photoVersion: null,
};

export const POST = (extra: Partial<Post> = {}): Post => ({
  id: 'p'.repeat(24).replace(/p/g, 'c'),
  memberId: AUTHOR.memberId,
  body: 'Je cherche un batteur pour du jazz à Nice',
  createdAt: '2026-11-29T10:00:00.000Z',
  editedAt: null,
  likeCount: 2,
  likedByMe: false,
  commentCount: 1,
  ...extra,
});
