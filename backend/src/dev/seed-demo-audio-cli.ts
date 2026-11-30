// npm run seed:demo-audio : remplace le son des pistes de démonstration d'une base locale déjà
// remplie par les MP3 du dossier sounds/, sans rien effacer d'autre.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { DEMO_SOUNDS_DIR, loadDemoSounds } from './demo-sounds.js';
import { assertLocal, replaceDemoAudio } from './seed-demo.js';

const uri = process.env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/listenin';
const logger = createLogger({ NODE_ENV: 'development', LOG_LEVEL: 'error' });

assertLocal(uri);
const sounds = await loadDemoSounds(DEMO_SOUNDS_DIR);
if (sounds.length === 0) {
  console.log(`Aucun MP3 dans ${DEMO_SOUNDS_DIR} : rien à remplacer.`);
  process.exit(0);
}
await connectDatabase(uri, logger);
const replaced = await replaceDemoAudio(sounds);
await disconnectDatabase();
console.log(
  `${replaced} pistes de démonstration avec de vrais sons : ${sounds.map((s) => s.name).join(', ')}.`,
);
