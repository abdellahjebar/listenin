import { mongoose } from '../../database.js';

/** Un membre ne veut plus recevoir de messages d'un autre (DOMAIN.md, ADR 0015). */
export interface BlockDocument {
  _id: mongoose.Types.ObjectId;
  blockerId: mongoose.Types.ObjectId;
  blockedId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const blockSchema = new mongoose.Schema<BlockDocument>(
  {
    blockerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    blockedId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });

export const BlockModel = mongoose.model<BlockDocument>('Block', blockSchema);
