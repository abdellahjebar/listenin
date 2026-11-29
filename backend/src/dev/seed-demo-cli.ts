// npm run seed:demo : vide la base locale et la remplit avec le jeu de démonstration.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { assertLocal, seedDemo, TEST_ACCOUNT } from './seed-demo.js';

const uri = process.env['MONGODB_URI'] ?? 'mongodb://127.0.0.1:27017/listenin';
const logger = createLogger({ NODE_ENV: 'development', LOG_LEVEL: 'error' });

assertLocal(uri);
await connectDatabase(uri, logger);
const { musicians, tracks } = await seedDemo(logger);
await disconnectDatabase();

// Aucun mot de passe affiché (SEC-9) : les identifiants de démonstration sont dans le README.
console.log(`Jeu de démonstration : ${musicians} musiciens, ${tracks} pistes.`);
console.log(`Compte de test : ${TEST_ACCOUNT.email} (mot de passe dans le README).`);
