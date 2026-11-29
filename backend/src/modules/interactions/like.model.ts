import { mongoose } from '../../database.js';

/** Un membre aime une piste (DOMAIN.md, ADR 0014). */
export interface LikeDocument {
  _id: mongoose.Types.ObjectId;
  trackId: mongoose.Types.ObjectId;
  memberId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const likeSchema = new mongoose.Schema<LikeDocument>(
  {
    trackId: { type: mongoose.Schema.Types.ObjectId, required: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Un like au plus par membre et par piste (invariant 9). Sert aussi « quelles pistes de cette
// page aime-t-il ? » et la suppression des likes d'une piste.
likeSchema.index({ trackId: 1, memberId: 1 }, { unique: true });

export const LikeModel = mongoose.model<LikeDocument>('Like', likeSchema);
