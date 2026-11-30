import type { Logger } from 'pino';
import type { mongoose } from './database.js';

/**
 * Événements internes entre modules (DOMAIN.md). Un module annonce ce qui lui est arrivé sans
 * connaître ceux qui en dépendent : le Portfolio annonce qu'une piste est supprimée, les
 * Interactions retirent ses likes. Évite qu'un module touche aux données d'un autre (MAI-3) ou
 * que deux modules dépendent l'un de l'autre.
 */
export interface DomainEvents {
  TrackDeleted: { trackId: mongoose.Types.ObjectId };
  SessionEnded: { sessionId: mongoose.Types.ObjectId };
  PostDeleted: { postId: mongoose.Types.ObjectId };
  /** Un like ou un commentaire sur un contenu (Interactions), pour les notifications (ADR 0019). */
  LikeAdded: ContentEvent;
  LikeRemoved: ContentEvent;
  CommentAdded: ContentEvent & { commentId: mongoose.Types.ObjectId; excerpt: string };
  CommentDeleted: { commentId: mongoose.Types.ObjectId };
  /** Messagerie : une demande reçue, acceptée, ou traitée (acceptée ou ignorée). */
  MessageRequested: ConversationEvent & { excerpt: string };
  ConversationAccepted: ConversationEvent;
  RequestResolved: {
    conversationId: mongoose.Types.ObjectId;
    recipientId: mongoose.Types.ObjectId;
  };
}

/** Qui a agi, sur quel contenu, appartenant à qui. */
export interface ContentEvent {
  targetType: 'track' | 'post';
  targetId: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
}

/** Qui a agi, dans quelle conversation, pour qui. */
export interface ConversationEvent {
  conversationId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  actorId: mongoose.Types.ObjectId;
}

/** Journal des abonnés en échec, quand l'appelant n'en fournit pas (posé par createApp). */
let defaultLog: Pick<Logger, 'error'> = {
  error: (...args: unknown[]) => console.error(...args),
};

export function useEventLogger(log: Pick<Logger, 'error'>): void {
  defaultLog = log;
}

type Handler<K extends keyof DomainEvents> = (event: DomainEvents[K]) => Promise<void>;

type AnyHandler = (event: DomainEvents[keyof DomainEvents]) => Promise<void>;

const handlers = new Map<keyof DomainEvents, AnyHandler[]>();

export function subscribe<K extends keyof DomainEvents>(type: K, handler: Handler<K>): void {
  // Chaque liste ne reçoit que des événements de son type (voir publish) : conversion sans risque.
  handlers.set(type, [...(handlers.get(type) ?? []), handler as AnyHandler]);
}

/**
 * Prévient chaque abonné, l'un après l'autre. L'action qui a eu lieu n'est pas annulée si un
 * abonné échoue : l'échec est journalisé, pour être rattrapé (FIA-2).
 */
export async function publish<K extends keyof DomainEvents>(
  type: K,
  event: DomainEvents[K],
  log: Pick<Logger, 'error'> = defaultLog,
): Promise<void> {
  for (const handler of handlers.get(type) ?? []) {
    try {
      await handler(event);
    } catch (error) {
      log.error({ err: error, event: type }, 'Abonné à un événement en échec');
    }
  }
}
