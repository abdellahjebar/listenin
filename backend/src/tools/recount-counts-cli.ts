// npm run counts:recount (en production : node dist/tools/recount-counts-cli.js) : remet les
// compteurs de likes et de commentaires au nombre réel (ADR 0014). Sans effet si tout est juste.
import { connectDatabase, disconnectDatabase } from '../database.js';
import { createLogger } from '../logger.js';
import { recountCounts } from '../modules/interactions/index.js';

const uri = process.env['MONGODB_URI'];
if (!uri) {
  console.error('MONGODB_URI est obligatoire.');
  process.exit(1);
}
const logger = createLogger({ NODE_ENV: 'production', LOG_LEVEL: 'error' });

await connectDatabase(uri, logger);
const fixed = await recountCounts();
await disconnectDatabase();
console.log(
  `Pistes corrigées : ${fixed.likes} pour les likes, ${fixed.comments} pour les commentaires.`,
);
