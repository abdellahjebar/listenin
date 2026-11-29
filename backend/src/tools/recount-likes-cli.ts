// npm run likes:recount (en production : node dist/tools/recount-likes-cli.js) : remet chaque
// compteur de likes au nombre réel (ADR 0014). Sans effet si tout est juste.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { recountLikes } from '../modules/interactions/index.js';

const uri = process.env['MONGODB_URI'];
if (!uri) {
  console.error('MONGODB_URI est obligatoire.');
  process.exit(1);
}
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'error' });

await connectDatabase(uri, logger);
const fixed = await recountLikes();
await disconnectDatabase();
console.log(`Compteurs de likes corrigés : ${fixed}.`);
