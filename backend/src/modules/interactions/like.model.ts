import { mongoose } from '../../database.js';
import type { TargetType } from './targets.js';

/** Un membre aime une piste ou une publication (DOMAIN.md, ADR 0014, 0016). */
export interface LikeDocument {
  _id: mongoose.Types.ObjectId;
  targetType: TargetType;
  targetId: mongoose.Types.ObjectId;
  memberId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const likeSchema = new mongoose.Schema<LikeDocument>(
  {
    targetType: { type: String, enum: ['track', 'post'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Un like au plus par membre et par contenu (invariant 9). Sert aussi « quels contenus de cette
// page aime-t-il ? » et la suppression des likes d'un contenu.
likeSchema.index({ targetType: 1, targetId: 1, memberId: 1 }, { unique: true });

export const LikeModel = mongoose.model<LikeDocument>('Like', likeSchema);
