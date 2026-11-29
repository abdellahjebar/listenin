import { mongoose } from './database.js';
import { ApiError } from './middleware/errors.js';

/**
 * Pagination par curseur des fils (ADR 0013), partagée par les modules : « Découvrir », les
 * commentaires, les conversations et leurs messages. Ordre : date décroissante (création, ou
 * dernier message pour les conversations), puis identifiant décroissant.
 */
interface Cursor {
  at: Date;
  id: mongoose.Types.ObjectId;
}

/** Curseur opaque : date et identifiant du dernier élément reçu, en base64url. */
export function encodeCursor(at: Date, id: mongoose.Types.ObjectId): string {
  return Buffer.from(`${at.getTime()}.${id.toString()}`).toString('base64url');
}

function decodeCursor(raw: string): Cursor {
  const match = /^(\d{1,15})\.([0-9a-f]{24})$/.exec(Buffer.from(raw, 'base64url').toString());
  if (!match) {
    throw new ApiError(400, 'InvalidCursor', 'Curseur illisible');
  }
  return { at: new Date(Number(match[1])), id: new mongoose.Types.ObjectId(match[2]) };
}

/**
 * Le filtre « strictement après ce curseur », à ajouter au filtre de la liste, pour un tri par
 * `field` décroissant puis `_id` décroissant. Opérateurs écrits par le serveur : marqués sûrs
 * pour sanitizeFilter (ADR 0008).
 */
export function afterCursor(raw: string | undefined, field = 'createdAt'): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  const cursor = decodeCursor(raw);
  return {
    $or: [
      { [field]: mongoose.trusted({ $lt: cursor.at }) },
      { [field]: cursor.at, _id: mongoose.trusted({ $lt: cursor.id }) },
    ],
  };
}

/**
 * Une page de `limit` éléments lus avec un de plus : sa présence dit s'il reste une suite.
 * `dateOf` donne la date du tri (par défaut, la date de création).
 */
export function pageOfFound<T extends { _id: mongoose.Types.ObjectId }>(
  found: T[],
  limit: number,
  dateOf: (item: T) => Date = (item) => (item as unknown as { createdAt: Date }).createdAt,
): { items: T[]; nextCursor: string | null } {
  const items = found.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: found.length > limit && last ? encodeCursor(dateOf(last), last._id) : null,
  };
}
