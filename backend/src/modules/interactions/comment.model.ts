import { mongoose } from '../../database.js';

/** Un commentaire d'un membre sous une piste (DOMAIN.md, ADR 0014). */
export interface CommentDocument {
  _id: mongoose.Types.ObjectId;
  trackId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  body: string;
  createdAt: Date;
}

const commentSchema = new mongoose.Schema<CommentDocument>(
  {
    trackId: { type: mongoose.Schema.Types.ObjectId, required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Les commentaires d'une piste, les plus récents d'abord, par curseur (ADR 0013, PERF-2) ; sert
// aussi la suppression de ceux d'une piste supprimée.
commentSchema.index({ trackId: 1, createdAt: -1, _id: -1 });

export const CommentModel = mongoose.model<CommentDocument>('Comment', commentSchema);
