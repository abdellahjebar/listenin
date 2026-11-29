import type { Request } from 'express';
import { z } from 'zod';
import { contractEnum } from '../../api/contract.js';
import type { components } from '../../api/schema.js';
import type { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { ApiError } from '../../middleware/errors.js';
import { AttestationModel } from './attestation.model.js';
import { checkAudio } from './audio-check.js';
import { audioStorage } from './audio-storage.js';
import { forViewer } from './reactions.js';
import { TrackModel, type TrackDocument } from './track.model.js';
import { receiveUpload, type FieldProblem } from './upload.js';

export type TrackView = components['schemas']['Track'];

const PEAKS = 1000;

/**
 * La piste telle que le contrat la décrit ; l'attestation n'y figure jamais (F3). `likedByMe`
 * dépend de qui regarde : forViewer le remplit.
 */
export function toView(track: TrackDocument): TrackView {
  return {
    id: track._id.toString(),
    memberId: track.ownerId.toString(),
    title: track.title,
    role: track.role as TrackView['role'],
    credits: track.credits,
    caption: track.caption ?? '',
    visibility: track.visibility,
    durationSeconds: track.audio.durationSeconds,
    peaks: track.peaks,
    likeCount: track.likeCount ?? 0,
    likedByMe: false,
    commentCount: track.commentCount ?? 0,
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
      caption: z.string().trim().max(280).default(''),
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
  caption: string;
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
      caption: fields.caption,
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

export type TrackPage = components['schemas']['TrackPage'];
export type TrackUpdate = components['schemas']['TrackUpdate'];

export interface Paging {
  page: number;
  pageSize: number;
}

const notFound = () => new ApiError(404, 'NotFound', 'Ressource inconnue');

async function pageOf(
  viewerId: mongoose.Types.ObjectId,
  filter: mongoose.mongo.Filter<TrackDocument>,
  { page, pageSize }: Paging,
): Promise<TrackPage> {
  const [tracks, total] = await Promise.all([
    TrackModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    TrackModel.countDocuments(filter),
  ]);
  return { items: await forViewer(viewerId, tracks.map(toView)), page, pageSize, total };
}

/** Mes pistes, privées comprises (A9). */
export function listOwnTracks(
  ownerId: mongoose.Types.ObjectId,
  paging: Paging,
): Promise<TrackPage> {
  return pageOf(ownerId, { ownerId }, paging);
}

/**
 * Les pistes *membres* d'un musicien (story 5). Ni les privées ni leur nombre (F1) : le filtre
 * est appliqué ici, par le Portfolio, jamais par l'appelant (DOMAIN.md).
 */
export function listMemberTracks(
  viewerId: mongoose.Types.ObjectId,
  memberId: mongoose.Types.ObjectId,
  paging: Paging,
): Promise<TrackPage> {
  return pageOf(viewerId, { ownerId: memberId, visibility: 'members' }, paging);
}

/**
 * Une piste que le membre a le droit de voir : la sienne, ou une piste *membres* (A13). Sinon
 * 404, sans révéler qu'elle existe (A14).
 */
async function findVisible(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<TrackDocument> {
  const track = await TrackModel.findById(trackId).lean();
  if (!track || (!track.ownerId.equals(viewerId) && track.visibility !== 'members')) {
    throw notFound();
  }
  return track;
}

export async function getTrack(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<TrackView> {
  const [view] = await forViewer(viewerId, [toView(await findVisible(viewerId, trackId))]);
  return view!;
}

/**
 * Modifie une de mes pistes (A10, A12). Celle d'un autre : 404, même visible, pour une règle
 * unique sur les pistes des autres (AUTHORIZATION.md).
 */
export async function updateOwnTrack(
  ownerId: mongoose.Types.ObjectId,
  trackId: string,
  update: TrackUpdate,
): Promise<TrackView> {
  const track = await TrackModel.findOneAndUpdate(
    { _id: trackId, ownerId },
    { $set: update },
    { returnDocument: 'after', runValidators: true, lean: true },
  );
  if (!track) {
    throw notFound();
  }
  const [view] = await forViewer(ownerId, [toView(track)]);
  return view!;
}

/**
 * Supprime une de mes pistes, puis son fichier (A11, invariant 3). La piste disparaît d'abord :
 * plus personne ne la voit. Si le fichier résiste, l'échec est journalisé pour être rattrapé
 * (FIA-2). L'attestation est conservée comme preuve. Les modules qui en dépendent (likes) sont
 * prévenus par l'événement TrackDeleted (invariant 10).
 */
export async function deleteOwnTrack(
  ownerId: mongoose.Types.ObjectId,
  trackId: string,
  log: Request['log'],
): Promise<void> {
  const track = await TrackModel.findOneAndDelete({ _id: trackId, ownerId }).lean();
  if (!track) {
    throw notFound();
  }
  const fileId = track.audio.fileId.toString();
  await audioStorage.current.remove(fileId).catch((error: unknown) => {
    log.error({ err: error, fileId }, 'Fichier audio orphelin');
  });
  await publish('TrackDeleted', { trackId: track._id }, log);
}

export interface TrackAudio {
  contentType: string;
  size: number;
  open(range?: { start: number; end: number }): ReturnType<typeof audioStorage.current.read>;
}

/** Le son d'une piste, avec les mêmes droits que la piste (A13, A14). */
export async function getTrackAudio(
  viewerId: mongoose.Types.ObjectId,
  trackId: string,
): Promise<TrackAudio> {
  const track = await findVisible(viewerId, trackId);
  const fileId = track.audio.fileId.toString();
  return {
    contentType: track.audio.contentType,
    size: track.audio.size,
    open: (range) => audioStorage.current.read(fileId, range),
  };
}
