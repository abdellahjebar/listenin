import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Démarre une base MongoDB en mémoire ; le premier lancement télécharge son binaire.
    globalSetup: ['test/global-setup.ts'],
    hookTimeout: 60_000,
    // Tests d'intégration : chaque compte créé passe par Argon2id (ADR 0006), lent par conception,
    // et les fichiers tournent en parallèle ; 5 s par défaut ne suffisent plus sur une machine
    // chargée ou en CI.
    testTimeout: 20_000,
  },
});
