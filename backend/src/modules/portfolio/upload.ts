import busboy from 'busboy';
import type { Request } from 'express';
import { ApiError } from '../../middleware/errors.js';
import type { AudioStorage, StoredAudio } from './audio-storage.js';

/** 50 Mo (ADR 0012). */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

export interface FieldProblem {
  target: string;
  message: string;
}

/** Ce que contient un corps multipart une fois lu : les champs, le fichier enregistré. */
export interface ReceivedUpload {
  fields: Record<string, string>;
  file: StoredAudio | null;
  /** Le fichier dépassait 50 Mo : il a été coupé, il faut le supprimer. */
  tooLarge: boolean;
  problems: FieldProblem[];
}

/**
 * Lit un corps multipart en flux (busboy) : le fichier va directement au stockage, sans passer
 * par la mémoire, et il est coupé à 50 Mo. Les champs sont seulement collectés : leur
 * vérification, et la suppression du fichier en cas de refus, reviennent à l'appelant.
 */
export function receiveUpload(req: Request, storage: AudioStorage): Promise<ReceivedUpload> {
  return new Promise((resolve, reject) => {
    const received: ReceivedUpload = { fields: {}, file: null, tooLarge: false, problems: [] };
    let saving: Promise<void> | null = null;

    let parser: busboy.Busboy;
    try {
      parser = busboy({
        headers: req.headers,
        limits: { files: 1, fields: 10, parts: 11, fileSize: MAX_AUDIO_BYTES, fieldSize: 8192 },
      });
    } catch {
      reject(new ApiError(400, 'BadRequest', 'Corps multipart illisible'));
      return;
    }

    parser.on('field', (name, value, info) => {
      if (info.valueTruncated) {
        received.problems.push({ target: name, message: 'Valeur trop longue' });
        return;
      }
      received.fields[name] = value;
    });

    parser.on('file', (name, stream, info) => {
      if (name !== 'file' || saving) {
        received.problems.push({ target: name, message: 'Fichier inattendu' });
        stream.resume();
        return;
      }
      stream.on('limit', () => {
        received.tooLarge = true;
      });
      saving = storage.save(stream, info.mimeType).then(
        (stored) => {
          received.file = stored;
        },
        (error: unknown) => {
          // Stockage en panne : on lit le reste du fichier pour que busboy aille au bout.
          stream.resume();
          throw error;
        },
      );
      // Le rejet est traité à la fin de la lecture ('close'), pas ici.
      saving.catch(() => undefined);
    });

    for (const limit of ['partsLimit', 'filesLimit', 'fieldsLimit'] as const) {
      parser.on(limit, () => received.problems.push({ target: 'body', message: 'Trop de champs' }));
    }

    parser.on('error', (error: Error) => {
      // Corps coupé ou mal formé : le fichier déjà enregistré, s'il y en a un, est supprimé.
      const cleanup = (saving ?? Promise.resolve())
        .then(() => (received.file ? storage.remove(received.file.id) : undefined))
        .catch(() => undefined);
      void cleanup.finally(() => reject(error));
    });

    parser.on('close', () => {
      (saving ?? Promise.resolve()).then(() => resolve(received), reject);
    });

    req.pipe(parser);
  });
}
