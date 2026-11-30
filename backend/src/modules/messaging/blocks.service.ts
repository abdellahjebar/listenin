import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { findMusicians, findProfileName } from '../profile/index.js';
import { BlockModel } from './block.model.js';

export type BlockList = components['schemas']['BlockList'];

const DUPLICATE_KEY = 11000;

/** Ce membre a-t-il bloqué cet autre ? */
export async function hasBlocked(
  blockerId: mongoose.Types.ObjectId,
  blockedId: mongoose.Types.ObjectId,
): Promise<boolean> {
  return (await BlockModel.exists({ blockerId, blockedId })) !== null;
}

/** Les membres que ce membre a bloqués. */
export async function blockedIdsOf(
  blockerId: mongoose.Types.ObjectId,
): Promise<mongoose.Types.ObjectId[]> {
  const blocks = await BlockModel.find({ blockerId }, { blockedId: 1 }).lean();
  return blocks.map((block) => block.blockedId);
}

/** Bloquer un membre (A32) ; sans effet si c'est déjà fait. Moi-même : 400 ; inconnu : 404. */
export async function blockMember(
  blockerId: mongoose.Types.ObjectId,
  memberId: string,
): Promise<void> {
  const blockedId = new mongoose.Types.ObjectId(memberId);
  if (blockedId.equals(blockerId)) {
    throw new ApiError(400, 'ValidationError', 'Impossible de se bloquer soi-même', [
      { target: 'memberId', message: 'Impossible de se bloquer soi-même' },
    ]);
  }
  if ((await findProfileName(blockedId)) === null) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  try {
    await BlockModel.create({ blockerId, blockedId });
  } catch (error) {
    if ((error as { code?: number }).code !== DUPLICATE_KEY) {
      throw error;
    }
  }
}

/** Débloquer un membre ; sans effet s'il n'était pas bloqué. */
export async function unblockMember(
  blockerId: mongoose.Types.ObjectId,
  memberId: string,
): Promise<void> {
  await BlockModel.deleteOne({ blockerId, blockedId: new mongoose.Types.ObjectId(memberId) });
}

/** Les membres que j'ai bloqués, le plus récent d'abord, avec leur nom. */
export async function listBlocks(blockerId: mongoose.Types.ObjectId): Promise<BlockList> {
  const blocks = await BlockModel.find({ blockerId }).sort({ createdAt: -1, _id: -1 }).lean();
  const musicians = await findMusicians(blocks.map((block) => block.blockedId));
  return {
    items: blocks.map((block) => ({
      memberId: block.blockedId.toString(),
      name: musicians.get(block.blockedId.toString())?.name ?? '',
      photoVersion: musicians.get(block.blockedId.toString())?.photoVersion ?? null,
    })),
  };
}
