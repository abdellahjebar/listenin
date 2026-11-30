// npm run seed:demo-activity : ajoute à une base locale déjà remplie les musiciens manquants et
// l'activité de démonstration (publications, likes, commentaires, conversations), sans rien
// effacer. Relancée, elle n'ajoute rien de plus.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { applyDemoActivity } from './demo-activity.js';
import { DEMO_SOUNDS_DIR, loadDemoSounds } from './demo-sounds.js';
import { assertLocal } from './seed-demo.js';

const uri = process.env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/listenin';
const logger = createLogger({ NODE_ENV: 'development', LOG_LEVEL: 'error' });

assertLocal(uri);
const sounds = await loadDemoSounds(DEMO_SOUNDS_DIR);
await connectDatabase(uri, logger);
const report = await applyDemoActivity(logger, sounds);
await disconnectDatabase();
console.log(
  `Ajouté : ${report.musicians} musiciens, ${report.posts} publications, ${report.likes} likes, ` +
    `${report.comments} commentaires, ${report.conversations} conversations.`,
);
