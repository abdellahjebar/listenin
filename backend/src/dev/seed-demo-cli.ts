// npm run seed:demo : vide la base locale et la remplit avec le jeu de démonstration, avec les
// MP3 du dossier sounds/ et les photos de demo-photos/ (racine du dépôt, jamais versionnés).
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { applyDemoActivity } from './demo-activity.js';
import { applyDemoPhotos, DEMO_PHOTOS_DIR, loadDemoPhotos } from './demo-photos.js';
import { DEMO_SOUNDS_DIR, loadDemoSounds } from './demo-sounds.js';
import { assertLocal, seedDemo, TEST_ACCOUNT } from './seed-demo.js';

const uri = process.env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/listenin';
const logger = createLogger({ NODE_ENV: 'development', LOG_LEVEL: 'error' });

assertLocal(uri);
await connectDatabase(uri, logger);
const sounds = await loadDemoSounds(DEMO_SOUNDS_DIR);
const { musicians, tracks } = await seedDemo(logger, sounds);
const photos = await applyDemoPhotos(loadDemoPhotos(DEMO_PHOTOS_DIR));
const activity = await applyDemoActivity(logger, sounds);
await disconnectDatabase();

// Aucun mot de passe affiché (SEC-9) : les identifiants de démonstration sont dans le README.
console.log(`Jeu de démonstration : ${musicians} musiciens, ${tracks} pistes.`);
console.log(
  sounds.length > 0
    ? `Sons : ${sounds.map((sound) => sound.name).join(', ')}.`
    : 'Sons : aucun MP3 dans sounds/, le petit fichier de test est répété.',
);
console.log(`Compte de test : ${TEST_ACCOUNT.email} (mot de passe dans le README).`);
console.log(
  photos.length > 0
    ? `Photos : ${photos.join(', ')}.`
    : 'Photos : aucune dans demo-photos/, les initiales restent.',
);
console.log(
  `Activité : ${activity.posts} publications, ${activity.likes} likes, ${activity.comments} commentaires, ${activity.conversations} conversations.`,
);
