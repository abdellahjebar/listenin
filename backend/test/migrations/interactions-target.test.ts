import { describe, expect, it } from 'vitest';
import { ensureIndexes, mongoose } from '../../src/database.js';
import { LikeModel } from '../../src/modules/interactions/like.model.js';
import { runMigrations } from '../../src/migrations/index.js';
import { useTestDatabase } from '../helpers/database.js';

useTestDatabase();

const silent = { info: () => undefined };

describe('Migration des likes et commentaires vers { type, id } (ADR 0016)', () => {
  it('les anciens documents prennent targetType et targetId ; l’ancien index disparaît ; idempotente', async () => {
    const db = mongoose.connection.db!;
    const likes = db.collection('likes');
    await LikeModel.collection.dropIndexes().catch(() => undefined);
    await likes.createIndex({ trackId: 1, memberId: 1 }, { unique: true });
    const trackId = new mongoose.Types.ObjectId();
    const [m1, m2] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
    await likes.insertMany([
      { trackId, memberId: m1, createdAt: new Date() },
      { trackId, memberId: m2, createdAt: new Date() },
    ]);
    await db.collection('comments').insertOne({
      trackId,
      authorId: m1,
      body: 'Ancien',
      createdAt: new Date(),
    });

    await runMigrations(silent);
    await runMigrations(silent);
    await ensureIndexes();

    const migrated = await likes.find().toArray();
    expect(migrated.every((like) => like['targetType'] === 'track' && like['targetId'])).toBe(true);
    expect(migrated.some((like) => 'trackId' in like)).toBe(false);
    expect((await likes.indexes()).some((index) => 'trackId' in index.key)).toBe(false);
    expect(await db.collection('comments').findOne({ targetType: 'track' })).toMatchObject({
      body: 'Ancien',
    });
    // Le nouvel index unique fonctionne : un autre membre peut aimer.
    await LikeModel.create({
      targetType: 'track',
      targetId: trackId,
      memberId: new mongoose.Types.ObjectId(),
    });
    expect(await likes.countDocuments()).toBe(3);
  });
});
