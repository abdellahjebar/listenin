import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeMp3, loadDemoSounds, peaksOf } from '../../src/dev/demo-sounds.js';

const SHORT_MP3 = fileURLToPath(new URL('../fixtures/audio/short.mp3', import.meta.url));
const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'listenin-sons-'));
  directories.push(directory);
  return directory;
}

describe('sons de démonstration (dossier sounds/)', () => {
  it('pics : le plus fort de chaque tranche, rapporté au plus fort, arrondi au centième', () => {
    const signal = new Float32Array([0.1, -0.5, 0.25, 0.2]);
    expect(peaksOf(signal, 2)).toEqual([1, 0.5]);
    expect(peaksOf(new Float32Array(0), 3)).toEqual([0, 0, 0]);
  });

  it('un vrai MP3 : sa durée et 1 000 pics lus dans le son', async () => {
    const { durationSeconds, peaks } = await analyzeMp3(readFileSync(SHORT_MP3));

    expect(durationSeconds).toBeGreaterThan(1.5);
    expect(durationSeconds).toBeLessThan(3);
    expect(peaks).toHaveLength(1000);
    expect(Math.max(...peaks)).toBe(1);
    expect(peaks.every((peak) => peak >= 0 && peak <= 1)).toBe(true);
  });

  it('le dossier : MP3 seulement, triés, sans doublon ; absent, rien', async () => {
    const directory = tempDirectory();
    copyFileSync(SHORT_MP3, join(directory, 'b.mp3'));
    copyFileSync(SHORT_MP3, join(directory, 'a.mp3'));
    writeFileSync(join(directory, 'notes.txt'), 'pas un son');

    const sounds = await loadDemoSounds(directory);
    expect(sounds.map((sound) => sound.name)).toEqual(['a.mp3']);
    expect(await loadDemoSounds(join(directory, 'absent'))).toEqual([]);
  });
});
