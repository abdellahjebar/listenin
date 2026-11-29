// Route du flux d'événements (ADR 0015), montée par app.ts sous /api/events.
import { Router } from 'express';
import { subscribe } from '../events.js';
import { ApiError } from '../middleware/errors.js';
import { currentMember, isSessionActive, requireSession } from '../modules/identity/index.js';
import { liveEvents, type LiveStream } from './events-hub.js';

/** Signal de vie : sous les 60 secondes après lesquelles nginx coupe une connexion muette. */
export const HEARTBEAT_MS = 25_000;
/** Flux par membre : un par onglet, et pas plus, pour ne pas épuiser les connexions. */
export const MAX_STREAMS_PER_MEMBER = 5;
/** Délai de reconnexion conseillé au navigateur. */
const RETRY_MS = 5_000;

let wired = false;

/** La déconnexion ferme aussitôt les flux de la session (événement SessionEnded). */
function wireSessionEnd(): void {
  if (wired) {
    return;
  }
  wired = true;
  subscribe('SessionEnded', ({ sessionId }) => {
    liveEvents.current.closeSession(sessionId.toString());
    return Promise.resolve();
  });
}

export function createEventsRouter(options: { heartbeatMs?: number } = {}): Router {
  wireSessionEnd();
  const heartbeatMs = options.heartbeatMs ?? HEARTBEAT_MS;
  const router = Router();

  router.get('/', requireSession, (req, res) => {
    const member = currentMember(res);
    const memberId = member.accountId.toString();
    const hub = liveEvents.current;
    if (hub.count(memberId) >= MAX_STREAMS_PER_MEMBER) {
      throw new ApiError(429, 'TooManyRequests', 'Trop de connexions ouvertes');
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    // no-transform : un middleware de compression ou un proxy ne retient pas les événements.
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    // Lu par nginx dans la réponse : chaque événement part sans attendre que le tampon se remplisse.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let open = true;
    const stream: LiveStream = {
      memberId,
      sessionId: member.sessionId.toString(),
      send(name, data) {
        if (open) {
          res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
        }
      },
      close() {
        if (open) {
          open = false;
          res.end();
        }
      },
    };

    // À chaque signal de vie, la session est revérifiée sans être prolongée : un onglet ouvert
    // ne la garde pas vivante sans action de l'utilisateur (ADR 0015).
    const heartbeat = setInterval(() => {
      isSessionActive(member.sessionId).then(
        (active) => (active ? res.write(': ping\n\n') : stream.close()),
        (error: unknown) => {
          req.log.error({ err: error }, 'Vérification de session impossible sur le flux');
          stream.close();
        },
      );
    }, heartbeatMs);

    res.on('close', () => {
      open = false;
      clearInterval(heartbeat);
      hub.remove(stream);
    });

    hub.add(stream);
    res.write(`retry: ${RETRY_MS}\n\n`);
    stream.send('ready', { memberId });
  });

  return router;
}
