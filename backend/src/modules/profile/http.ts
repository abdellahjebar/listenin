// Routes HTTP du module Profil, montées par app.ts. Elles ne sont pas exportées par index.ts :
// les autres modules n'utilisent que les fonctions de index.ts (MAI-3).
import { Router } from 'express';
import { limitRequests } from '../../middleware/rate-limit.js';
import { currentMember, requireSession } from '../identity/index.js';
import type { PhotoSize } from './photo-processing.js';
import { readPhoto, removeOwnPhoto, setOwnPhoto } from './photos.service.js';
import {
  getMemberProfile,
  getOwnProfile,
  saveOwnProfile,
  searchMusicians,
  type ProfileUpdate,
} from './profiles.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Le changement de photo est lu par sa route, hors du validateur du contrat (ADR 0020). */
export const PROFILE_PHOTO_PATH = /^\/api\/profiles\/me\/photo\/?$/;

export function createProfilesRouter(): Router {
  const router = Router();

  // Toutes les routes du profil sont réservées aux membres connectés (A4 à A7) : 401 sinon.
  router.use(requireSession);

  router.get('/me', async (_req, res) => {
    res.json(await getOwnProfile(currentMember(res).accountId));
  });

  router.put('/me', async (req, res) => {
    // Le corps a déjà été validé par le contrat (listes fermées, longueurs, contact).
    res.json(await saveOwnProfile(currentMember(res).accountId, req.body as ProfileUpdate));
  });

  router.put(
    '/me/photo',
    // 20 changements par jour et par membre (ADR 0020), quelle que soit son adresse IP.
    limitRequests({
      limit: 20,
      windowMs: DAY_MS,
      keyBy: (req) => (req.res ? currentMember(req.res).accountId.toString() : ''),
    }),
    async (req, res) => {
      res.json(await setOwnPhoto(currentMember(res).accountId, req));
    },
  );

  router.delete('/me/photo', async (_req, res) => {
    await removeOwnPhoto(currentMember(res).accountId);
    res.status(204).end();
  });

  // Mêmes droits qu'un profil (A6) ; l'adresse change avec la photo : cache d'un an. Contenu
  // inactif servi sans domaine séparé (Google, 2023) : type exact, nosniff, CSP fermée.
  router.get('/:memberId/photo/:photoVersion', async (req, res) => {
    const size = Number(req.query['size'] ?? 96) as PhotoSize;
    const image = await readPhoto(req.params.memberId, req.params.photoVersion, size);
    res
      .set({
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin',
      })
      .send(image);
  });

  // Avant « /:memberId », qui sinon prendrait « search » pour un identifiant.
  router.get('/search', async (req, res) => {
    // Paramètres déjà vérifiés par le contrat (listes fermées, longueurs, pagination).
    const text = (name: string) =>
      typeof req.query[name] === 'string' ? req.query[name] : undefined;
    res.json(
      await searchMusicians(currentMember(res).accountId, {
        instrument: text('instrument'),
        genre: text('genre'),
        city: text('city'),
        page: Number(req.query['page'] ?? 1),
        pageSize: Number(req.query['pageSize'] ?? 20),
      }),
    );
  });

  router.get('/:memberId', async (req, res) => {
    res.json(await getMemberProfile(req.params.memberId));
  });

  return router;
}
