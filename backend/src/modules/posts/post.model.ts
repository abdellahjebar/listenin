import { mongoose } from '../../database.js';

/** Une publication de texte (DOMAIN.md, ADR 0016). */
export interface PostDocument {
  _id: mongoose.Types.ObjectId;
  /** Son auteur, pour toute sa vie (invariant 14). */
  authorId: mongoose.Types.ObjectId;
  body: string;
  editedAt: Date | null;
  /** Tenus par les Interactions, comme ceux d'une piste (ADR 0014, 0016). */
  likeCount: number;
  commentCount: number;
  createdAt: Date;
}

const postSchema = new mongoose.Schema<PostDocument>(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
    editedAt: { type: Date, default: null },
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// « Découvrir » : les plus récentes d'abord, par curseur (ADR 0013, PERF-2).
postSchema.index({ createdAt: -1, _id: -1 });
// Les publications d'un membre, sur son profil.
postSchema.index({ authorId: 1, createdAt: -1, _id: -1 });

export const PostModel = mongoose.model<PostDocument>('Post', postSchema);
