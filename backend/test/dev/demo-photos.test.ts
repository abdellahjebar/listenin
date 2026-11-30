import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { applyDemoPhotos, loadDemoPhotos } from '../../src/dev/demo-photos.js';
import { seedDemo, TEST_ACCOUNT } from '../../src/dev/seed-demo.js';
import { createLogger } from '../../src/logger.js';
import { AccountModel } from '../../src/modules/identity/account.model.js';
import { ProfileModel } from '../../src/modules/profile/profile.model.js';
import { useTestDatabase } from '../helpers/database.js';

useTestDatabase();

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

const portrait = () =>
  sharp({ create: { width: 300, height: 400, channels: 3, background: '#335' } })
    .jpeg()
    .toBuffer();

describe('photos de démonstration (dossier demo-photos/)', () => {
  it('le dossier : images seulement, rangées par début d’adresse ; absent, rien', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'listenin-photos-'));
    directories.push(directory);
    writeFileSync(join(directory, 'Ines.Moreau.jpg'), await portrait());
    writeFileSync(join(directory, 'notes.txt'), 'pas une image');

    expect([...loadDemoPhotos(directory).keys()]).toEqual(['ines.moreau']);
    expect(loadDemoPhotos(join(directory, 'absent')).size).toBe(0);
  });

  it('posées sur les comptes de démonstration seulement, ré-encodées comme une vraie photo', async () => {
    await seedDemo(createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'info' }));
    const photo = await portrait();

    const applied = await applyDemoPhotos(
      new Map([
        ['ines.moreau', photo],
        ['inconnu', photo],
        [TEST_ACCOUNT.email.split('@')[0]!, photo],
      ]),
    );

    expect(applied).toEqual(['ines.moreau']);
    const ines = await AccountModel.findOne({ email: 'ines.moreau@example.com' });
    const test = await AccountModel.findOne({ email: TEST_ACCOUNT.email });
    expect((await ProfileModel.findOne({ accountId: ines!._id }))!.photoVersion).toMatch(
      /^[A-Za-z0-9_-]{16}$/,
    );
    expect((await ProfileModel.findOne({ accountId: test!._id }))!.photoVersion).toBeNull();
  }, 120_000);
});
