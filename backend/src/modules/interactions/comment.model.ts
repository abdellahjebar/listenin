import { mongoose } from '../../database.js';
import type { TargetType } from './targets.js';

/** Un commentaire d'un membre sous une piste ou une publication (DOMAIN.md, ADR 0014, 0016). */
export interface CommentDocument {
  _id: mongoose.Types.ObjectId;
  targetType: TargetType;
  targetId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  body: string;
  createdAt: Date;
}

const commentSchema = new mongoose.Schema<CommentDocument>(
  {
    targetType: { type: String, enum: ['track', 'post'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Les commentaires d'un contenu, les plus récents d'abord, par curseur (ADR 0013, PERF-2) ;
// sert aussi la suppression de ceux d'un contenu supprimé.
commentSchema.index({ targetType: 1, targetId: 1, createdAt: -1, _id: -1 });

export const CommentModel = mongoose.model<CommentDocument>('Comment', commentSchema);
