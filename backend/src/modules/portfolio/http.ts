// Routes HTTP du module Portfolio, montées par app.ts. Elles ne sont pas exportées par index.ts :
// les autres modules n'utilisent que les fonctions de index.ts (MAI-3).
import { Router } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import { uploadTrack } from './tracks.service.js';

/** Le dépôt, lu en flux hors du validateur du contrat (voir app.ts). */
export const TRACK_UPLOAD_PATH = /^\/api\/tracks\/?$/;

const DAY_MS = 24 * 60 * 60 * 1000;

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

  return router;
}
