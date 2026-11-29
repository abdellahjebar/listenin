// Module Découverte et recherche (DOMAIN.md) : il ne possède rien, il lit le Portfolio et les
// Publications par leurs interfaces publiques (MAI-3).
import { Router, type Request } from 'express';
import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { encodeCursor } from '../../pagination.js';
import { currentMember, requireSession } from '../identity/index.js';
import { feedTracks } from '../portfolio/index.js';
import { feedPosts } from '../posts/index.js';

export type DiscoverPage = components['schemas']['DiscoverPage'];
type DiscoverItem = DiscoverPage['items'][number];

const dateOf = (item: DiscoverItem) => (item.kind === 'track' ? item.track : item.post).createdAt;
const idOf = (item: DiscoverItem) => (item.kind === 'track' ? item.track : item.post).id;

/**
 * « Découvrir » (stories 10 et 17, ADR 0016) : les pistes *membres* et les publications, les plus
 * récentes d'abord. Chaque source donne ses `limit + 1` premiers éléments après le curseur ; les
 * `limit` premiers de la fusion sont donc exacts, et la suite commence strictement après le
 * dernier gardé (ADR 0013), quoi qu'il arrive entre deux chargements.
 */
export async function discover(
  viewerId: mongoose.Types.ObjectId,
  options: { before?: string; limit: number },
): Promise<DiscoverPage> {
  // Une de plus que demandé, de chaque côté : sa présence dit s'il reste une suite.
  const ask = { before: options.before, limit: options.limit + 1 };
  const [tracks, posts] = await Promise.all([feedTracks(viewerId, ask), feedPosts(viewerId, ask)]);
  const merged: DiscoverItem[] = [...tracks, ...posts].sort((a, b) => {
    const byDate = Date.parse(dateOf(b)) - Date.parse(dateOf(a));
    return byDate !== 0 ? byDate : idOf(b).localeCompare(idOf(a));
  });
  const items = merged.slice(0, options.limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      merged.length > options.limit && last
        ? encodeCursor(new Date(dateOf(last)), new mongoose.Types.ObjectId(idOf(last)))
        : null,
  };
}

/** /api/tracks/discover : l'adresse du fil reste celle du contrat (story 10). */
export function createDiscoverRouter(): Router {
  const router = Router();
  router.use(requireSession);
  router.get('/', async (req: Request, res) => {
    res.json(
      await discover(currentMember(res).accountId, {
        before: typeof req.query['before'] === 'string' ? req.query['before'] : undefined,
        // limit : déjà vérifié et converti par le validateur du contrat (1 à 50).
        limit: Number(req.query['limit'] ?? 20),
      }),
    );
  });
  return router;
}
