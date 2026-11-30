import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MPEGDecoder } from 'mpg123-decoder';

/** Comme l'écran de dépôt (ADR 0012) : 1 000 pics, et 15 minutes au plus. */
const PEAK_COUNT = 1000;
const MAX_SECONDS = 15 * 60;
/** Le décodeur reçoit le fichier par tranches : sa mémoire reste petite. */
const SLICE_BYTES = 64 * 1024;

/** Le dossier des sons de démonstration : `DEMO_SOUNDS_DIR`, sinon `sounds/` à la racine du dépôt. */
export const DEMO_SOUNDS_DIR =
  process.env['DEMO_SOUNDS_DIR'] ?? fileURLToPath(new URL('../../../sounds/', import.meta.url));

/** Un son de démonstration : son contenu, sa vraie durée et ses vrais pics. */
export interface DemoSound {
  name: string;
  content: Buffer;
  durationSeconds: number;
  peaks: number[];
}

/**
 * 1000 pics entre 0 et 1, arrondis au centième : pour chaque tranche, l'échantillon le plus fort,
 * puis tout est rapporté au plus fort du morceau. Même calcul que `computePeaks` de l'écran de
 * dépôt (frontend/src/app/shared/audio/analyze.ts), ici sur un signal déjà réduit à un canal.
 */
export function peaksOf(signal: Float32Array, count = PEAK_COUNT): number[] {
  const peaks = new Array<number>(count).fill(0);
  if (signal.length === 0) {
    return peaks;
  }
  for (let index = 0; index < count; index++) {
    const start = Math.floor((index * signal.length) / count);
    const end = Math.max(start + 1, Math.floor(((index + 1) * signal.length) / count));
    let loudest = 0;
    for (let sample = start; sample < end && sample < signal.length; sample++) {
      loudest = Math.max(loudest, Math.abs(signal[sample]!));
    }
    peaks[index] = loudest;
  }
  const max = Math.max(...peaks);
  return peaks.map((peak) => (max > 0 ? Math.round((peak / max) * 100) / 100 : 0));
}

/** Décode un MP3 : sa durée, et l'amplitude la plus forte de tous les canaux, échantillon par échantillon. */
export async function analyzeMp3(
  content: Buffer,
): Promise<{ durationSeconds: number; peaks: number[] }> {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  try {
    const parts: Float32Array[] = [];
    let total = 0;
    let sampleRate = 0;
    for (let offset = 0; offset < content.length; offset += SLICE_BYTES) {
      const decoded = decoder.decode(content.subarray(offset, offset + SLICE_BYTES));
      if (decoded.samplesDecoded === 0) {
        continue;
      }
      sampleRate = decoded.sampleRate;
      const mono = new Float32Array(decoded.samplesDecoded);
      for (const channel of decoded.channelData) {
        for (let i = 0; i < mono.length; i++) {
          mono[i] = Math.max(mono[i]!, Math.abs(channel[i] ?? 0));
        }
      }
      parts.push(mono);
      total += mono.length;
    }
    if (total === 0 || sampleRate === 0) {
      throw new Error('Aucun son décodé');
    }
    const signal = new Float32Array(total);
    let position = 0;
    for (const part of parts) {
      signal.set(part, position);
      position += part.length;
    }
    return {
      durationSeconds: Math.round((total / sampleRate) * 100) / 100,
      peaks: peaksOf(signal),
    };
  } finally {
    decoder.free();
  }
}

/**
 * Les MP3 d'un dossier local (par défaut `sounds/` à la racine du dépôt, jamais versionné), triés
 * par nom, sans doublon (même contenu). Aucun dossier, ou aucun MP3 : une liste vide, et le jeu de
 * démonstration garde son petit fichier de test.
 */
export async function loadDemoSounds(directory: string): Promise<DemoSound[]> {
  if (!existsSync(directory)) {
    return [];
  }
  const seen = new Set<string>();
  const sounds: DemoSound[] = [];
  const names = readdirSync(directory)
    .filter((name) => name.toLowerCase().endsWith('.mp3'))
    .sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    const content = readFileSync(join(directory, name));
    const hash = createHash('sha256').update(content).digest('hex');
    if (seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    const analysis = await analyzeMp3(content);
    if (analysis.durationSeconds > MAX_SECONDS) {
      throw new Error(`${name} dure plus de 15 minutes (ADR 0012)`);
    }
    sounds.push({ name, content, ...analysis });
  }
  return sounds;
}
