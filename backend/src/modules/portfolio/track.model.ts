import { mongoose } from '../../database.js';

export type Visibility = 'private' | 'members';

/** Une piste (DOMAIN.md) : elle appartient à un seul membre, pour toute sa vie. */
export interface TrackDocument {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  title: string;
  /** Code de la liste fermée des instruments (ADR 0011), vérifié contre le contrat. */
  role: string;
  credits: string;
  /** Ce que le musicien dit en partageant la piste ; chaîne vide si aucune. */
  caption: string;
  visibility: Visibility;
  audio: {
    fileId: mongoose.Types.ObjectId;
    contentType: 'audio/mpeg' | 'audio/mp4';
    size: number;
    /** Lue par le serveur dans le fichier, jamais fournie par le navigateur (ADR 0012). */
    durationSeconds: number;
  };
  /** 1000 nombres entre 0 et 1, ou null : le lecteur montre alors une barre de progression. */
  peaks: number[] | null;
  /** Nombre de likes, tenu par les Interactions et recompté au besoin (ADR 0014). */
  likeCount: number;
  /** Nombre de commentaires, tenu comme likeCount (ADR 0014). */
  commentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const trackSchema = new mongoose.Schema<TrackDocument>(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    role: { type: String, required: true },
    credits: { type: String, default: '', trim: true, maxlength: 500 },
    caption: { type: String, default: '', trim: true, maxlength: 280 },
    // Privée à sa création (invariant 1).
    visibility: { type: String, enum: ['private', 'members'], default: 'private' },
    audio: {
      fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
      contentType: { type: String, enum: ['audio/mpeg', 'audio/mp4'], required: true },
      size: { type: Number, required: true, min: 0 },
      durationSeconds: { type: Number, required: true, min: 0 },
    },
    peaks: { type: [Number], default: null },
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// « Mes pistes » (story 7) et, plus tard, « Découvrir » (story 10) : les plus récentes d'abord.
trackSchema.index({ ownerId: 1, createdAt: -1 });
// « Découvrir » : filtre sur la visibilité, ordre par date puis identifiant (ADR 0013, PERF-2).
trackSchema.index({ visibility: 1, createdAt: -1, _id: -1 });
// Recherche de pistes (story 12) : mots entiers du titre, sans casse ni accents. Langue neutre :
// le français rapprocherait les formes d'un mot et ferait trouver « blues » pour « blu », ce
// que la story exclut (ADR 0005). La visibilité en tête : seules les pistes *membres* sont
// lues (A17, PERF-2).
trackSchema.index(
  { visibility: 1, title: 'text' },
  { default_language: 'none', name: 'visibility_title_text' },
);

export const TrackModel = mongoose.model<TrackDocument>('Track', trackSchema);
