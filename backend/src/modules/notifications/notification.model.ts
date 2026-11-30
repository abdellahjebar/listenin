import { mongoose } from '../../database.js';

export type NotificationType = 'like' | 'comment' | 'message_request' | 'request_accepted';
export type NotificationTargetType = 'track' | 'post' | 'conversation';

/** Conservation des notifications (ADR 0019), comme GitHub. */
export const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
/** Membres gardés pour la phrase « X, Y et N autres ». */
export const MAX_ACTORS = 5;

/**
 * Une notification, ou un groupe : les likes d'un même contenu forment un seul document
 * (`groupKey`), mis à jour à chaque like (ADR 0019).
 */
export interface NotificationDocument {
  _id: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  type: NotificationType;
  target: { type: NotificationTargetType; id: mongoose.Types.ObjectId };
  /** Unique par destinataire : `like:track:<id>`, `comment:<id>`, `request:<id>`… */
  groupKey: string;
  /** Les derniers membres, le plus récent d'abord (5 au plus). */
  actors: mongoose.Types.ObjectId[];
  actorCount: number;
  /** Extrait d'un commentaire ou d'une demande ; chaîne vide sinon. */
  excerpt: string;
  updatedAt: Date;
  /** Vue : le panneau a été ouvert depuis (le badge ne la compte plus). */
  seenAt: Date | null;
  /** Lue : on a cliqué dessus, ou tout marqué comme lu (le point disparaît). */
  readAt: Date | null;
  /** Suppression automatique par l'index TTL. */
  expiresAt: Date;
}

const notificationSchema = new mongoose.Schema<NotificationDocument>({
  recipientId: { type: mongoose.Schema.Types.ObjectId, required: true },
  type: {
    type: String,
    enum: ['like', 'comment', 'message_request', 'request_accepted'],
    required: true,
  },
  target: {
    type: { type: String, enum: ['track', 'post', 'conversation'], required: true },
    id: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  groupKey: { type: String, required: true },
  actors: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  actorCount: { type: Number, default: 0 },
  excerpt: { type: String, default: '' },
  updatedAt: { type: Date, required: true },
  seenAt: { type: Date, default: null },
  readAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
});

notificationSchema.index({ recipientId: 1, groupKey: 1 }, { unique: true });
// La liste, la plus récente d'abord, par curseur (ADR 0013).
notificationSchema.index({ recipientId: 1, updatedAt: -1, _id: -1 });
// Le badge : les non vues.
notificationSchema.index({ recipientId: 1, seenAt: 1 });
// Suppression des contenus supprimés.
notificationSchema.index({ 'target.type': 1, 'target.id': 1 });
// Conservation de 90 jours (MongoDB supprime environ une fois par minute).
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema,
);
