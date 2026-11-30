import { mongoose } from '../../database.js';

/** Une taille de la photo : un carré WebP, sans métadonnée (ADR 0020). */
export interface PhotoVariant {
  size: number;
  data: Buffer;
}

/**
 * La photo de profil d'un membre (ADR 0020) : une seule à la fois, en trois tailles. Quelques
 * dizaines de Ko en tout : un document suffit, loin de la limite de 16 Mo.
 */
export interface ProfilePhotoDocument {
  memberId: mongoose.Types.ObjectId;
  /** Aléatoire, change à chaque photo ; recopiée dans le profil (`photoVersion`). */
  version: string;
  variants: PhotoVariant[];
  updatedAt: Date;
}

const profilePhotoSchema = new mongoose.Schema<ProfilePhotoDocument>(
  {
    memberId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    version: { type: String, required: true },
    variants: {
      type: [
        new mongoose.Schema<PhotoVariant>(
          { size: { type: Number, required: true }, data: { type: Buffer, required: true } },
          { _id: false },
        ),
      ],
      required: true,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const ProfilePhotoModel = mongoose.model<ProfilePhotoDocument>(
  'ProfilePhoto',
  profilePhotoSchema,
  'profilePhotos',
);
