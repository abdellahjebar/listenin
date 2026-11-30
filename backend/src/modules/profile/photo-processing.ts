import { fileTypeFromBuffer } from 'file-type';
import sharp, { type Metadata } from 'sharp';
import { ApiError } from '../../middleware/errors.js';

/** Bornes de l'ADR 0020. */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 40_000_000;
export const MIN_PHOTO_SIDE = 128;
export const PHOTO_SIZES = [96, 256, 512] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

/** Les seuls formats admis, reconnus par le contenu ; jamais SVG (actif), GIF ni HEIC. */
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);
/** Le décodeur lit un fichier hostile : sa taille est bornée avant tout décodage (OWASP). */
const DECODE_OPTIONS = {
  limitInputPixels: MAX_PHOTO_PIXELS,
  failOn: 'error',
  animated: false,
} as const;

const unreadable = () => new ApiError(422, 'UnreadableImage', 'Image illisible ou incomplète');

/**
 * Vérifie une photo par son contenu, puis la ré-encode (ADR 0020) : remise à l'endroit
 * (orientation EXIF), recadrée en carré au centre, en 96, 256 et 512 px, WebP. sharp n'écrit
 * aucune métadonnée par défaut : position GPS, appareil et date disparaissent. Le fichier reçu
 * n'est jamais gardé.
 */
export async function processPhoto(input: Buffer): Promise<{ size: PhotoSize; data: Buffer }[]> {
  const type = await fileTypeFromBuffer(input);
  if (!type || !ACCEPTED.has(type.mime)) {
    throw new ApiError(415, 'UnsupportedImageFormat', 'Format refusé : JPEG, PNG ou WebP');
  }

  let metadata: Metadata;
  try {
    // L'en-tête seul, sans décoder les pixels : la taille annoncée est vérifiée juste après,
    // avant tout décodage (le décodage garde ensuite la même limite, par sécurité).
    metadata = await sharp(input, { ...DECODE_OPTIONS, limitInputPixels: false }).metadata();
  } catch {
    throw unreadable();
  }
  const { width, height, format } = metadata;
  if (!format || !SHARP_FORMATS.has(format) || (metadata.pages ?? 1) > 1) {
    throw new ApiError(415, 'UnsupportedImageFormat', 'Format refusé : JPEG, PNG ou WebP');
  }
  if (!width || !height) {
    throw unreadable();
  }
  if (width * height > MAX_PHOTO_PIXELS) {
    throw new ApiError(422, 'ImageTooLarge', 'Image trop grande : 40 mégapixels au plus');
  }
  if (Math.min(width, height) < MIN_PHOTO_SIDE) {
    throw new ApiError(422, 'ImageTooSmall', 'Image trop petite : 128 × 128 pixels au moins');
  }

  try {
    const oriented = sharp(input, DECODE_OPTIONS).rotate();
    return await Promise.all(
      PHOTO_SIZES.map(async (size) => ({
        size,
        data: await oriented
          .clone()
          .resize(size, size, { fit: 'cover', position: 'centre' })
          .webp({ quality: 82 })
          .toBuffer(),
      })),
    );
  } catch {
    throw unreadable();
  }
}
