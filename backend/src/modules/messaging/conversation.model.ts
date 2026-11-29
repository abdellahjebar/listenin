import { mongoose } from '../../database.js';

export type ConversationStatus = 'request' | 'accepted';

/** Une conversation à deux (DOMAIN.md, ADR 0015). */
export interface ConversationDocument {
  _id: mongoose.Types.ObjectId;
  /** Les deux participants, triés : une liste, pour que les groupes s'ajoutent plus tard. */
  participants: mongoose.Types.ObjectId[];
  /** Les deux identifiants triés et joints : une seule conversation par paire (invariant 11). */
  pairKey: string;
  status: ConversationStatus;
  initiatorId: mongoose.Types.ObjectId;
  lastMessage: { body: string; authorId: mongoose.Types.ObjectId; createdAt: Date };
  lastMessageAt: Date;
  /** Dernière lecture par participant (clé : identifiant du membre). */
  readAt: Map<string, Date>;
  /** Destinataires qui ont ignoré la demande ; elle reste récupérable. */
  ignoredBy: mongoose.Types.ObjectId[];
  createdAt: Date;
}

const conversationSchema = new mongoose.Schema<ConversationDocument>(
  {
    participants: { type: [mongoose.Schema.Types.ObjectId], required: true },
    pairKey: { type: String, required: true },
    status: { type: String, enum: ['request', 'accepted'], required: true },
    initiatorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    lastMessage: {
      body: { type: String, required: true },
      authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
      createdAt: { type: Date, required: true },
    },
    lastMessageAt: { type: Date, required: true },
    readAt: { type: Map, of: Date, default: () => new Map() },
    ignoredBy: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

conversationSchema.index({ pairKey: 1 }, { unique: true });
// Mes conversations, la plus récemment active d'abord, par curseur (ADR 0013, PERF-2).
conversationSchema.index({ participants: 1, lastMessageAt: -1, _id: -1 });

export const ConversationModel = mongoose.model<ConversationDocument>(
  'Conversation',
  conversationSchema,
);

/** La clé d'une paire de membres, dans l'ordre : la même quel que soit l'auteur. */
export function pairKeyOf(a: mongoose.Types.ObjectId, b: mongoose.Types.ObjectId): string {
  return [a.toString(), b.toString()].sort().join(':');
}
