import { mongoose } from './database.js';
import { ApiError } from './middleware/errors.js';

/**
 * Pagination par curseur des fils (ADR 0013), partagée par les modules : « Découvrir », les
 * commentaires. Ordre : date de création décroissante, puis identifiant décroissant.
 */
interface Cursor {
  createdAt: Date;
  id: mongoose.Types.ObjectId;
}

/** Curseur opaque : date et identifiant du dernier élément reçu, en base64url. */
export function encodeCursor(item: { createdAt: Date; _id: mongoose.Types.ObjectId }): string {
  return Buffer.from(`${item.createdAt.getTime()}.${item._id.toString()}`).toString('base64url');
}

function decodeCursor(raw: string): Cursor {
  const match = /^(\d{1,15})\.([0-9a-f]{24})$/.exec(Buffer.from(raw, 'base64url').toString());
  if (!match) {
    throw new ApiError(400, 'InvalidCursor', 'Curseur illisible');
  }
  return { createdAt: new Date(Number(match[1])), id: new mongoose.Types.ObjectId(match[2]) };
}

/**
 * Le filtre « strictement après ce curseur », à ajouter au filtre de la liste. Opérateurs écrits
 * par le serveur : marqués sûrs pour sanitizeFilter (ADR 0008).
 */
export function afterCursor(raw: string | undefined): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  const cursor = decodeCursor(raw);
  return {
    $or: [
      { createdAt: mongoose.trusted({ $lt: cursor.createdAt }) },
      { createdAt: cursor.createdAt, _id: mongoose.trusted({ $lt: cursor.id }) },
    ],
  };
}

/** Une page de `limit` éléments lus avec un de plus : sa présence dit s'il reste une suite. */
export function pageOfFound<T extends { createdAt: Date; _id: mongoose.Types.ObjectId }>(
  found: T[],
  limit: number,
): { items: T[]; nextCursor: string | null } {
  const items = found.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: found.length > limit && last ? encodeCursor(last) : null };
}
