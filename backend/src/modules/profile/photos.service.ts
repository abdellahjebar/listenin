import { randomBytes } from 'node:crypto';
import busboy from 'busboy';
import type { Request } from 'express';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { MAX_PHOTO_BYTES, processPhoto, type PhotoSize } from './photo-processing.js';
import { ProfilePhotoModel } from './profile-photo.model.js';
import { ProfileModel } from './profile.model.js';

/** 16 caractères base64url, imprévisibles : l'adresse de la photo change avec elle. */
function newVersion(): string {
  return randomBytes(12).toString('base64url');
}

/**
 * Lit le champ `photo` d'un corps multipart, en mémoire : 8 Mo au plus (au-delà, 413 sans lire
 * plus loin que la limite). Un seul fichier, aucun autre champ.
 */
function receivePhoto(req: Request): Promise<Buffer> {
  if (!req.is('multipart/form-data')) {
    return Promise.reject(
      new ApiError(415, 'UnsupportedMediaType', 'Corps multipart/form-data attendu'),
    );
  }
  return new Promise((resolve, reject) => {
    let parser: busboy.Busboy;
    try {
      parser = busboy({
        headers: req.headers,
        // Un champ texte est accepté par busboy puis refusé ici, avec son nom dans la réponse.
        limits: { files: 1, fields: 1, parts: 2, fileSize: MAX_PHOTO_BYTES },
      });
    } catch {
      reject(new ApiError(400, 'BadRequest', 'Corps multipart illisible'));
      return;
    }
    const chunks: Buffer[] = [];
    const problems: { target: string; message: string }[] = [];
    let received = false;
    let tooLarge = false;

    parser.on('file', (name, stream) => {
      if (name !== 'photo' || received) {
        problems.push({ target: name, message: 'Fichier inattendu' });
        stream.resume();
        return;
      }
      received = true;
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('limit', () => {
        tooLarge = true;
      });
    });
    parser.on('field', (name) => problems.push({ target: name, message: 'Champ inattendu' }));
    for (const limit of ['partsLimit', 'filesLimit', 'fieldsLimit'] as const) {
      parser.on(limit, () => problems.push({ target: 'body', message: 'Trop de champs' }));
    }
    parser.on('error', () => reject(new ApiError(400, 'BadRequest', 'Corps multipart illisible')));
    parser.on('close', () => {
      if (tooLarge) {
        reject(new ApiError(413, 'PhotoTooLarge', 'Fichier trop volumineux : 8 Mo au plus'));
      } else if (!received || problems.length > 0) {
        reject(
          new ApiError(400, 'ValidationError', 'La requête ne respecte pas le contrat', [
            ...problems,
            ...(received ? [] : [{ target: 'photo', message: 'Fichier manquant' }]),
          ]),
        );
      } else {
        resolve(Buffer.concat(chunks));
      }
    });
    req.pipe(parser);
  });
}

/** Change ma photo (A42, ADR 0020) : vérifiée, ré-encodée, l'ancienne remplacée. */
export async function setOwnPhoto(
  accountId: mongoose.Types.ObjectId,
  req: Request,
): Promise<{ photoVersion: string }> {
  return storePhoto(accountId, await receivePhoto(req));
}

/**
 * Vérifie, ré-encode et enregistre une photo pour ce membre (ADR 0020) ; la route et le jeu de
 * démonstration passent par ici, avec les mêmes règles.
 */
export async function storePhoto(
  accountId: mongoose.Types.ObjectId,
  input: Buffer,
): Promise<{ photoVersion: string }> {
  const variants = await processPhoto(input);
  if (!(await ProfileModel.exists({ accountId }))) {
    throw new ApiError(404, 'ProfileMissing', 'Profil à compléter');
  }
  const version = newVersion();
  // La photo d'abord, le profil ensuite : un profil ne pointe jamais vers une photo absente.
  await ProfilePhotoModel.findOneAndUpdate(
    { memberId: accountId },
    { $set: { version, variants } },
    { upsert: true },
  );
  await ProfileModel.updateOne({ accountId }, { $set: { photoVersion: version } });
  return { photoVersion: version };
}

/** Retire ma photo (A42) : les initiales la remplacent. */
export async function removeOwnPhoto(accountId: mongoose.Types.ObjectId): Promise<void> {
  await ProfileModel.updateOne({ accountId }, { $set: { photoVersion: null } });
  await ProfilePhotoModel.deleteOne({ memberId: accountId });
}

/** La photo d'un membre, à cette version et à cette taille ; 404 si elle a changé ou n'existe pas. */
export async function readPhoto(
  memberId: string,
  version: string,
  size: PhotoSize,
): Promise<Buffer> {
  const photo = await ProfilePhotoModel.findOne(
    { memberId: new mongoose.Types.ObjectId(memberId), version },
    { variants: 1 },
  ).lean();
  const variant = photo?.variants.find((candidate) => candidate.size === size);
  if (!variant) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  // Lu sans Mongoose (lean) : le binaire arrive en Binary de BSON.
  const data = variant.data as unknown as Buffer | { buffer: Uint8Array };
  return Buffer.isBuffer(data) ? data : Buffer.from(data.buffer);
}
