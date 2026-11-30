import { mongoose } from '../../database.js';

/**
 * Ce que le musicien publie sur lui (stories 3, 4). Les codes d'instruments et de genres sont
 * vérifiés par le contrat OpenAPI, seule source des listes fermées (ADR 0011) : ce schéma garde
 * la forme et les longueurs, sans recopier les listes.
 */
export interface ProfileDocument {
  accountId: mongoose.Types.ObjectId;
  name: string;
  instruments: string[];
  genres: string[];
  /** Saisie libre ; chaîne vide si non renseignée. */
  city: string;
  bio: string;
  /** Lien https ou adresse e-mail, visible des membres seulement (A7) ; null si aucun. */
  contact: string | null;
  /** Version de la photo de profil (ADR 0020), ou null sans photo ; l'image est dans profilePhotos. */
  photoVersion: string | null;
  /** Posée par Mongoose (timestamps) : « Membre depuis … ». */
  createdAt: Date;
}

const MAX_TAGS = 10;
const atMost = (max: number) => (values: string[]) => values.length <= max;

const profileSchema = new mongoose.Schema<ProfileDocument>(
  {
    // Un compte a exactement un profil (DOMAIN.md).
    accountId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    // Les profils créés à l'inscription n'ont que le nom : les valeurs par défaut les complètent.
    instruments: { type: [String], default: [], validate: atMost(MAX_TAGS) },
    genres: { type: [String], default: [], validate: atMost(MAX_TAGS) },
    city: { type: String, default: '', trim: true, maxlength: 100 },
    bio: { type: String, default: '', trim: true, maxlength: 1000 },
    contact: { type: String, default: null, maxlength: 254 },
    photoVersion: { type: String, default: null },
  },
  { timestamps: true },
);

/**
 * Comparaison française sans casse ni accents (ADR 0005) : « nice » vaut « Nice » et « Nicé ».
 * La recherche l'utilise ; un index ne sert une requête que s'il a la même collation.
 */
export const SEARCH_COLLATION = { locale: 'fr', strength: 1 } as const;

// Recherche de musiciens (story 11, PERF-2) : un index par critère, suivi du nom pour le tri.
profileSchema.index(
  { instruments: 1, name: 1 },
  { collation: SEARCH_COLLATION, name: 'instruments_name_fr' },
);
profileSchema.index(
  { genres: 1, name: 1 },
  { collation: SEARCH_COLLATION, name: 'genres_name_fr' },
);
profileSchema.index({ city: 1, name: 1 }, { collation: SEARCH_COLLATION, name: 'city_name_fr' });

export const ProfileModel = mongoose.model<ProfileDocument>('Profile', profileSchema);
