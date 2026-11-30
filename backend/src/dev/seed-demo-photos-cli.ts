// npm run seed:demo-photos : pose les photos du dossier demo-photos/ sur les comptes de
// démonstration d'une base locale déjà remplie, sans rien effacer d'autre.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { applyDemoPhotos, DEMO_PHOTOS_DIR, loadDemoPhotos } from './demo-photos.js';
import { assertLocal } from './seed-demo.js';

const uri = process.env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/listenin';
const logger = createLogger({ NODE_ENV: 'development', LOG_LEVEL: 'error' });

assertLocal(uri);
const photos = loadDemoPhotos(DEMO_PHOTOS_DIR);
if (photos.size === 0) {
  console.log(`Aucune photo dans ${DEMO_PHOTOS_DIR} : rien à poser.`);
  process.exit(0);
}
await connectDatabase(uri, logger);
const applied = await applyDemoPhotos(photos);
await disconnectDatabase();
console.log(`Photos posées : ${applied.join(', ') || 'aucune (comptes introuvables)'}.`);
