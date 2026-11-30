import type { AppNotification } from '../../core/api/notifications-api';
import { notificationLink, notificationSentence } from './notification-text';

const ADA = { memberId: 'a'.repeat(24), name: 'Ada Lovelace', photoVersion: null };
const MALIK = { memberId: 'b'.repeat(24), name: 'Malik Diop', photoVersion: null };

const NOTIFICATION = (extra: Partial<AppNotification> = {}): AppNotification => ({
  id: 'n'.repeat(24),
  type: 'like',
  target: { type: 'track', id: 't'.repeat(24) },
  targetTitle: 'Nuit sur la Baie',
  actors: [ADA],
  actorCount: 1,
  excerpt: '',
  updatedAt: '2026-11-30T10:00:00.000Z',
  seen: false,
  read: false,
  ...extra,
});

const text = (n: AppNotification) =>
  notificationSentence(n)
    .map((part) => part.text)
    .join('');
const strong = (n: AppNotification) =>
  notificationSentence(n)
    .filter((part) => part.strong)
    .map((part) => part.text);

describe('notificationSentence (phrases des notifications, ADR 0019)', () => {
  it('un like, deux likes, plusieurs likes : les noms en gras, le verbe accordé', () => {
    expect(text(NOTIFICATION())).toBe('Ada Lovelace a aimé votre morceau « Nuit sur la Baie »');
    expect(strong(NOTIFICATION())).toEqual(['Ada Lovelace']);

    const two = NOTIFICATION({ actors: [ADA, MALIK], actorCount: 2 });
    expect(text(two)).toBe(
      'Ada Lovelace et Malik Diop ont aimé votre morceau « Nuit sur la Baie »',
    );
    expect(strong(two)).toEqual(['Ada Lovelace', 'Malik Diop']);

    const many = NOTIFICATION({ actors: [ADA, MALIK], actorCount: 5 });
    expect(text(many)).toBe(
      'Ada Lovelace et 4 autres personnes ont aimé votre morceau « Nuit sur la Baie »',
    );
  });

  it('une publication, un commentaire, une demande, une demande acceptée', () => {
    const post = NOTIFICATION({
      type: 'comment',
      target: { type: 'post', id: 'p'.repeat(24) },
      targetTitle: 'Je cherche un batteur',
    });
    expect(text(post)).toBe('Ada Lovelace a commenté votre publication « Je cherche un batteur »');

    const request = NOTIFICATION({
      type: 'message_request',
      target: { type: 'conversation', id: 'c'.repeat(24) },
      targetTitle: null,
    });
    expect(text(request)).toBe('Ada Lovelace vous a envoyé une demande de message');
    expect(text({ ...request, type: 'request_accepted' })).toBe(
      'Ada Lovelace a accepté votre demande de message',
    );
  });

  it('un titre absent : la phrase reste juste', () => {
    expect(text(NOTIFICATION({ targetTitle: null }))).toBe('Ada Lovelace a aimé votre morceau');
  });
});

describe('notificationLink (où mène un clic, ADR 0019)', () => {
  it('piste : Mes pistes ; publication : Mon profil ; conversation : la conversation', () => {
    expect(notificationLink(NOTIFICATION())).toEqual({
      path: ['/mes-pistes'],
      query: { piste: 't'.repeat(24) },
    });
    expect(
      notificationLink(NOTIFICATION({ target: { type: 'post', id: 'p'.repeat(24) } })),
    ).toEqual({ path: ['/profil'], query: { publication: 'p'.repeat(24) } });
    expect(
      notificationLink(NOTIFICATION({ target: { type: 'conversation', id: 'c'.repeat(24) } })),
    ).toEqual({ path: ['/messages', 'c'.repeat(24)], query: {} });
  });
});
