import type { Request } from 'express';
import { z } from 'zod';
import { contractEnum } from '../../api/contract.js';
import type { components } from '../../api/schema.js';
import type { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { AttestationModel } from './attestation.model.js';
import { checkAudio } from './audio-check.js';
import { audioStorage } from './audio-storage.js';
import { TrackModel, type TrackDocument } from './track.model.js';
import { receiveUpload, type FieldProblem } from './upload.js';

export type TrackView = components['schemas']['Track'];

const PEAKS = 1000;

/** La piste telle que le contrat la décrit ; l'attestation n'y figure jamais (F3). */
export function toView(track: TrackDocument): TrackView {
  return {
    id: track._id.toString(),
    memberId: track.ownerId.toString(),
    title: track.title,
    role: track.role as TrackView['role'],
    credits: track.credits,
    visibility: track.visibility,
    durationSeconds: track.audio.durationSeconds,
    peaks: track.peaks,
    createdAt: track.createdAt.toISOString(),
  };
}

/** Les champs du dépôt, selon le schéma TrackUpload du contrat (lu hors du validateur). */
function uploadFields() {
  const roles = contractEnum('Instrument') as [string, ...string[]];
  return z
    .object({
      title: z.string().trim().min(1).max(120),
      role: z.enum(roles),
      credits: z.string().trim().max(500).default(''),
      attestation: z.literal('true', { error: "L'attestation de droits est obligatoire" }),
      peaks: z.string().max(8000).optional(),
    })
    .strict();
}

const peaksSchema = z.array(z.number().min(0).max(1)).length(PEAKS);

interface UploadFields {
  title: string;
  role: string;
  credits: string;
  peaks: number[] | null;
}

function parseFields(fields: Record<string, string>, problems: FieldProblem[]): UploadFields {
  const details = [...problems];
  const parsed = uploadFields().safeParse(fields);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const keys = issue.code === 'unrecognized_keys' ? issue.keys : [issue.path.join('.')];
      for (const key of keys) {
        details.push({ target: key || 'body', message: issue.message });
      }
    }
  }

  let peaks: number[] | null = null;
  if (parsed.success && parsed.data.peaks !== undefined) {
    let json: unknown;
    try {
      json = JSON.parse(parsed.data.peaks);
    } catch {
      json = undefined;
    }
    const checked = peaksSchema.safeParse(json);
    if (checked.success) {
      peaks = checked.data;
    } else {
      details.push({ target: 'peaks', message: `${PEAKS} nombres entre 0 et 1 attendus` });
    }
  }

  if (details.length > 0 || !parsed.success) {
    throw new ApiError(400, 'ValidationError', 'La requête ne respecte pas le contrat', details);
  }
  return { ...parsed.data, peaks };
}

/**
 * Dépôt d'une piste (A8), tout ou rien (FIA-1) : le fichier d'abord, vérifié, puis la piste,
 * puis l'attestation. Au moindre refus ou échec, ce qui a été écrit est retiré.
 */
export async function uploadTrack(
  ownerId: mongoose.Types.ObjectId,
  req: Request,
): Promise<TrackView> {
  if (!req.is('multipart/form-data')) {
    throw new ApiError(415, 'UnsupportedMediaType', 'Corps multipart/form-data attendu');
  }
  const storage = audioStorage.current;
  const received = await receiveUpload(req, storage);
  const file = received.file;

  try {
    if (received.tooLarge) {
      throw new ApiError(413, 'AudioTooLarge', 'Fichier trop volumineux : 50 Mo au plus');
    }
    const problems = file
      ? received.problems
      : [...received.problems, { target: 'file', message: 'Fichier manquant' }];
    const fields = parseFields(received.fields, problems);
    if (!file) {
      throw new Error('Fichier absent malgré la validation');
    }
    const audio = await checkAudio(storage, file);

    const track = await TrackModel.create({
      ownerId,
      title: fields.title,
      role: fields.role,
      credits: fields.credits,
      audio: { fileId: file.id, size: file.size, ...audio },
      peaks: fields.peaks,
    });
    try {
      // Aucune piste sans attestation (invariant 4).
      await AttestationModel.create({
        memberId: ownerId,
        trackId: track._id,
        trackTitle: track.title,
        attestedAt: new Date(),
      });
    } catch (error) {
      await TrackModel.deleteOne({ _id: track._id });
      throw error;
    }
    return toView(track.toObject());
  } catch (error) {
    if (file) {
      await storage.remove(file.id).catch((removal: unknown) => {
        // Fichier orphelin : journalisé pour être retiré plus tard (ADR 0005).
        req.log.error({ err: removal, fileId: file.id }, 'Fichier audio orphelin');
      });
    }
    throw error;
  }
}
