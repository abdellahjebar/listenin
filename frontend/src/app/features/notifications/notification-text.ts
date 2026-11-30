import type { AppNotification } from '../../core/api/notifications-api';

/** Une phrase en morceaux : les noms en gras, le reste en texte courant. */
export interface Fragment {
  text: string;
  strong?: boolean;
}

/** « Awa », « Awa et Malik », « Awa et 3 autres personnes ». */
function who(notification: AppNotification): Fragment[] {
  const [first, second] = notification.actors;
  const firstName = first?.name ?? 'Un membre';
  const others = notification.actorCount - 1;
  if (others <= 0) {
    return [{ text: firstName, strong: true }];
  }
  if (others === 1 && second) {
    return [
      { text: firstName, strong: true },
      { text: ' et ' },
      { text: second.name, strong: true },
    ];
  }
  return [
    { text: firstName, strong: true },
    { text: others === 1 ? ' et 1 autre personne' : ` et ${others} autres personnes` },
  ];
}

function what(notification: AppNotification): string {
  const title = notification.targetTitle ? ` « ${notification.targetTitle} »` : '';
  return notification.target.type === 'post'
    ? ` votre publication${title}`
    : ` votre morceau${title}`;
}

/** La phrase d'une notification, par type (ADR 0019). */
export function notificationSentence(notification: AppNotification): Fragment[] {
  const plural = notification.actorCount > 1;
  switch (notification.type) {
    case 'like':
      return [
        ...who(notification),
        { text: plural ? ' ont aimé' : ' a aimé' },
        { text: what(notification) },
      ];
    case 'comment':
      return [...who(notification), { text: ' a commenté' }, { text: what(notification) }];
    case 'message_request':
      return [...who(notification), { text: ' vous a envoyé une demande de message' }];
    case 'request_accepted':
      return [...who(notification), { text: ' a accepté votre demande de message' }];
  }
}

/** Où mène un clic (ADR 0019, section 5). */
export function notificationLink(notification: AppNotification): {
  path: string[];
  query: Record<string, string>;
} {
  const { type, id } = notification.target;
  switch (type) {
    case 'track':
      return { path: ['/mes-pistes'], query: { piste: id } };
    case 'post':
      return { path: ['/profil'], query: { publication: id } };
    case 'conversation':
      return { path: ['/messages', id], query: {} };
  }
}
