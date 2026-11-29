// Routes HTTP du module Portfolio, montées par app.ts. Elles ne sont pas exportées par index.ts :
// les autres modules n'utilisent que les fonctions de index.ts (MAI-3).
import type { Readable } from 'node:stream';
import { Router, type Request, type Response } from 'express';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { findProfileName } from '../profile/index.js';
import { discoverTracks } from './discover.service.js';
import { searchTracks } from './search.service.js';
import {
  deleteOwnTrack,
  getTrack,
  getTrackAudio,
  listMemberTracks,
  listOwnTracks,
  updateOwnTrack,
  uploadTrack,
  type Paging,
  type TrackUpdate,
} from './tracks.service.js';

/** Le dépôt, lu en flux hors du validateur du contrat (voir app.ts). */
export const TRACK_UPLOAD_PATH = /^\/api\/tracks\/?$/;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Page et taille déjà vérifiées et converties en nombres par le validateur du contrat. */
function pagingOf(req: Request): Paging {
  return { page: Number(req.query['page'] ?? 1), pageSize: Number(req.query['pageSize'] ?? 20) };
}

/**
 * Envoie le son, en entier ou la plage demandée (PERF-3). Une plage illisible ou multiple est
 * ignorée (RFC 9110) ; une plage hors du fichier reçoit 416.
 */
function sendAudio(
  req: Request,
  res: Response,
  audio: Awaited<ReturnType<typeof getTrackAudio>>,
): void {
  res.setHeader('Accept-Ranges', 'bytes');
  const ranges = req.headers.range ? req.range(audio.size, { combine: true }) : undefined;
  if (ranges === -1) {
    // Avant tout en-tête audio : l'erreur part au format commun, en JSON.
    res.setHeader('Content-Range', `bytes */${audio.size}`);
    throw new ApiError(416, 'RangeNotSatisfiable', 'Plage hors du fichier');
  }

  res.setHeader('Content-Type', audio.contentType);
  // Contenu réservé aux membres : jamais gardé par un cache partagé.
  res.setHeader('Cache-Control', 'private, no-cache');

  let stream: Readable;
  if (Array.isArray(ranges) && ranges.length === 1 && ranges.type === 'bytes') {
    const { start, end } = ranges[0]!;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${audio.size}`);
    res.setHeader('Content-Length', String(end - start + 1));
    stream = audio.open({ start, end: end + 1 });
  } else {
    res.status(200);
    res.setHeader('Content-Length', String(audio.size));
    stream = audio.open();
  }

  stream.on('error', (error) => {
    req.log.error({ err: error }, 'Lecture audio interrompue');
    res.destroy(error);
  });
  stream.pipe(res);
}

export function createTracksRouter(): Router {
  const router = Router();

  // Toutes les routes du portfolio sont réservées aux membres connectés : 401 sinon.
  router.use(requireSession);

  router.post(
    '/',
    // 20 dépôts par jour et par membre (ADR 0012), quelle que soit son adresse IP.
    limitRequests({
      limit: 20,
      windowMs: DAY_MS,
      keyBy: (req) => (req.res ? currentMember(req.res).accountId.toString() : ''),
    }),
    async (req, res) => {
      const track = await uploadTrack(currentMember(res).accountId, req);
      res.status(201).location(`/api/tracks/${track.id}`).json(track);
    },
  );

  router.get('/mine', async (req, res) => {
    res.json(await listOwnTracks(currentMember(res).accountId, pagingOf(req)));
  });

  // Avant « /:trackId », qui sinon prendrait « search » pour un identifiant.
  router.get('/search', async (req, res) => {
    res.json(
      await searchTracks({
        viewerId: currentMember(res).accountId,
        q: typeof req.query['q'] === 'string' ? req.query['q'] : '',
        ...pagingOf(req),
      }),
    );
  });

  // Avant « /:trackId », qui sinon prendrait « discover » pour un identifiant.
  router.get('/discover', async (req, res) => {
    const before = typeof req.query['before'] === 'string' ? req.query['before'] : undefined;
    // limit : déjà vérifié et converti par le validateur du contrat (1 à 50).
    res.json(
      await discoverTracks({
        viewerId: currentMember(res).accountId,
        before,
        limit: Number(req.query['limit'] ?? 20),
      }),
    );
  });

  router.get('/:trackId', async (req, res) => {
    res.json(await getTrack(currentMember(res).accountId, req.params.trackId));
  });

  router.patch('/:trackId', async (req, res) => {
    // Le corps a déjà été validé par le contrat (champs connus, longueurs, listes fermées).
    const update = req.body as TrackUpdate;
    res.json(await updateOwnTrack(currentMember(res).accountId, req.params.trackId, update));
  });

  router.delete('/:trackId', async (req, res) => {
    await deleteOwnTrack(currentMember(res).accountId, req.params.trackId, req.log);
    res.status(204).end();
  });

  router.get('/:trackId/audio', async (req, res) => {
    sendAudio(req, res, await getTrackAudio(currentMember(res).accountId, req.params.trackId));
  });

  return router;
}

/** Les pistes *membres* d'un musicien, montées sous /api/profiles/:memberId/tracks. */
export function createMemberTracksRouter(): Router {
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  router.get('/', async (req: Request<{ memberId: string }>, res) => {
    const memberId = new mongoose.Types.ObjectId(req.params.memberId);
    if ((await findProfileName(memberId)) === null) {
      throw new ApiError(404, 'NotFound', 'Ressource inconnue');
    }
    res.json(await listMemberTracks(currentMember(res).accountId, memberId, pagingOf(req)));
  });

  return router;
}
