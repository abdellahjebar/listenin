import { mongoose } from '../../database.js';

/** Un message dans une conversation (DOMAIN.md, ADR 0015). */
export interface MessageDocument {
  _id: mongoose.Types.ObjectId;
  conversationId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  body: string;
  createdAt: Date;
}

const messageSchema = new mongoose.Schema<MessageDocument>(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Les messages d'une conversation, les plus récents d'abord, par curseur (ADR 0013).
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

export const MessageModel = mongoose.model<MessageDocument>('Message', messageSchema);
