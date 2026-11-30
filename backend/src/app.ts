import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { OPENAPI_SPEC_PATH } from './api/contract.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { useEventLogger } from './events.js';
import { createEventsRouter } from './live/http.js';
import { requireSameOrigin } from './middleware/origin.js';
import { createAccountsRouter, createSessionsRouter } from './modules/identity/index.js';
import { createDiscoverRouter } from './modules/discovery/feed.js';
import { createProfileStatsRouter } from './modules/discovery/profile-stats.js';
import { createCommentsRouters, createLikeRouter } from './modules/interactions/http.js';
import { wireInteractions } from './modules/interactions/index.js';
import {
  createBlocksRouter,
  createConversationsRouter,
  createMemberConversationRouter,
} from './modules/messaging/http.js';
import {
  createMemberTracksRouter,
  createTracksRouter,
  TRACK_UPLOAD_PATH,
} from './modules/portfolio/http.js';
import { createNotificationsRouter } from './modules/notifications/http.js';
import { wireNotifications } from './modules/notifications/index.js';
import { createMemberPostsRouter, createPostsRouter } from './modules/posts/http.js';
import { createProfilesRouter, PROFILE_PHOTO_PATH } from './modules/profile/http.js';
import { healthRouter } from './routes/health.js';

export { OPENAPI_SPEC_PATH };

export interface AppOptions {
  /** Origine de l'application web, seule admise sur les requêtes qui modifient des données. */
  appOrigin: string;
  /** Les tests valident aussi chaque réponse : une réponse hors contrat les fait échouer (ADR 0007). */
  validateResponses?: boolean;
  /** Nombre de proxys de confiance (voir TRUST_PROXY dans config.ts). */
  trustProxy?: number;
  /** Intervalle du signal de vie du flux d'événements ; raccourci par les tests. */
  liveHeartbeatMs?: number;
}

/** Construit l'application sans ouvrir de port : le serveur réel et les tests l'utilisent tous deux. */
export function createApp(logger: Logger, options: AppOptions): Express {
  const app = express();
  useEventLogger(logger);
  wireInteractions();
  wireNotifications();
  // Derrière nginx, req.ip devient l'adresse du visiteur, lue dans X-Forwarded-For.
  app.set('trust proxy', options.trustProxy ?? 0);

  app.use(helmet());
  app.use(pinoHttp({ logger }));
  app.use(requireSameOrigin(options.appOrigin));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Toute requête est comparée au contrat avant d'atteindre une route : hors contrat, 400 (SEC-3).
  app.use(
    OpenApiValidator.middleware({
      apiSpec: OPENAPI_SPEC_PATH,
      validateRequests: true,
      validateResponses: options.validateResponses ?? false,
      // L'authentification est vérifiée par requireSession, qui répond au format commun.
      validateSecurity: false,
      // Le dépôt d'une piste est lu en flux vers le stockage, sans passer par la mémoire : sa
      // route applique elle-même les règles du contrat (ADR 0012), comme celle de la photo de
      // profil (ADR 0020). Le flux d'événements ne se
      // termine jamais : aucune réponse à valider (ADR 0015).
      ignorePaths: (path: string) =>
        TRACK_UPLOAD_PATH.test(path) || PROFILE_PHOTO_PATH.test(path) || path === '/api/events',
    }),
  );

  app.use('/api/health', healthRouter);
  app.use('/api/events', createEventsRouter({ heartbeatMs: options.liveHeartbeatMs }));
  app.use('/api/accounts', createAccountsRouter());
  app.use('/api/sessions', createSessionsRouter());
  // Avant le routeur du profil : « /:memberId/tracks » appartient au Portfolio,
  // « /:memberId/conversation » à la Messagerie, « /:memberId/posts » aux Publications.
  app.use('/api/profiles/:memberId/tracks', createMemberTracksRouter());
  app.use('/api/profiles/:memberId/conversation', createMemberConversationRouter());
  app.use('/api/profiles/:memberId/posts', createMemberPostsRouter());
  app.use('/api/profiles/:memberId/stats', createProfileStatsRouter());
  app.use('/api/profiles', createProfilesRouter());
  const comments = createCommentsRouters();
  // Avant le routeur des pistes, qui prendrait « discover » pour un identifiant.
  app.use('/api/tracks/discover', createDiscoverRouter());
  app.use('/api/tracks/:trackId/like', createLikeRouter('track'));
  app.use('/api/tracks/:trackId/comments', comments.track);
  app.use('/api/tracks', createTracksRouter());
  app.use('/api/posts/:postId/like', createLikeRouter('post'));
  app.use('/api/posts/:postId/comments', comments.post);
  app.use('/api/posts', createPostsRouter());
  app.use('/api/conversations', createConversationsRouter());
  app.use('/api/blocks', createBlocksRouter());
  app.use('/api/notifications', createNotificationsRouter());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
