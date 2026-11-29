import type { Logger } from 'pino';
import { mongoose } from '../database.js';

/**
 * Migrations des données, lancées à chaque démarrage avant la création des index : chacune est
 * idempotente (sans effet si elle est déjà faite). Elles travaillent sur les collections
 * brutes, sans les modèles, pour ne dépendre d'aucun module.
 */
type Migration = { name: string; run: (db: mongoose.mongo.Db) => Promise<number> };

/**
 * ADR 0016 : likes et commentaires visent une cible `{ type, id }`. Les anciens documents
 * (`trackId`) deviennent `targetType: 'track'`, `targetId`. Les anciens index sur `trackId` sont
 * supprimés d'abord : un index unique sur un champ disparu bloquerait les nouveaux likes.
 */
const interactionTargets: Migration = {
  name: 'interactions-target',
  async run(db) {
    let changed = 0;
    for (const name of ['likes', 'comments']) {
      const collection = db.collection(name);
      const exists = (await db.listCollections({ name }).toArray()).length > 0;
      if (!exists) {
        continue;
      }
      for (const index of await collection.indexes()) {
        if (index.name && 'trackId' in index.key) {
          await collection.dropIndex(index.name);
        }
      }
      const result = await collection.updateMany(
        { trackId: { $exists: true } },
        { $rename: { trackId: 'targetId' }, $set: { targetType: 'track' } },
      );
      changed += result.modifiedCount;
    }
    return changed;
  },
};

const MIGRATIONS: Migration[] = [interactionTargets];

export async function runMigrations(logger: Pick<Logger, 'info'>): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Migrations sans connexion à MongoDB');
  }
  for (const migration of MIGRATIONS) {
    const changed = await migration.run(db);
    if (changed > 0) {
      logger.info({ migration: migration.name, changed }, 'Migration appliquée');
    }
  }
}
