import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mongoose } from '../database.js';
import { AccountModel } from '../modules/identity/account.model.js';
import { storePhoto } from '../modules/profile/photos.service.js';

/** Le dossier des photos de démonstration : `DEMO_PHOTOS_DIR`, sinon `demo-photos/` à la racine. */
export const DEMO_PHOTOS_DIR =
  process.env['DEMO_PHOTOS_DIR'] ??
  fileURLToPath(new URL('../../../demo-photos/', import.meta.url));

const IMAGE = /^\.(jpe?g|png|webp)$/i;

/**
 * Les photos d'un dossier local jamais versionné, rangées par membre : le nom du fichier est le
 * début de son adresse (`ines.moreau.jpg` pour `ines.moreau@example.com`). Aucun dossier : rien.
 */
export function loadDemoPhotos(directory: string): Map<string, Buffer> {
  if (!existsSync(directory)) {
    return new Map();
  }
  return new Map(
    readdirSync(directory)
      .filter((name) => IMAGE.test(extname(name)))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => [
        name.slice(0, -extname(name).length).toLowerCase(),
        readFileSync(join(directory, name)),
      ]),
  );
}

/**
 * Pose ces photos sur les comptes de démonstration (`@example.com`), comme une vraie photo :
 * vérifiée et ré-encodée (ADR 0020). Les autres comptes ne sont jamais touchés. Rend les noms
 * des comptes changés.
 */
export async function applyDemoPhotos(photos: Map<string, Buffer>): Promise<string[]> {
  const applied: string[] = [];
  for (const [localPart, content] of photos) {
    const account = await AccountModel.findOne(
      { email: `${localPart}@example.com` },
      { _id: 1 },
    ).lean<{ _id: mongoose.Types.ObjectId }>();
    if (!account) {
      continue;
    }
    await storePhoto(account._id, content);
    applied.push(localPart);
  }
  return applied;
}
