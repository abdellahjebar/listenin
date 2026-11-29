import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

/** Le contrat est à la racine de backend/ : deux niveaux au-dessus de src/api/ comme de dist/api/. */
export const OPENAPI_SPEC_PATH = fileURLToPath(new URL('../../openapi.yaml', import.meta.url));

interface Contract {
  components: { schemas: Record<string, { enum?: string[] }> };
}

let contract: Contract | undefined;

/**
 * Les valeurs d'une liste fermée du contrat (ADR 0011). Le contrat en reste la seule source :
 * une route qui lit son corps hors du validateur (dépôt d'un fichier) vérifie les mêmes listes.
 */
export function contractEnum(schema: string): readonly string[] {
  contract ??= parse(readFileSync(OPENAPI_SPEC_PATH, 'utf8')) as Contract;
  const values = contract.components.schemas[schema]?.enum;
  if (!values) {
    throw new Error(`Liste fermée absente du contrat : ${schema}`);
  }
  return values;
}
