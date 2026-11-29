/** Formats, taille et durée admis (ADR 0012). Le serveur revérifie par le contenu (SEC-6). */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 15 * 60;
export const PEAK_COUNT = 1000;
const ACCEPTED_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
]);
const ACCEPTED_EXTENSIONS = /\.(mp3|m4a)$/i;
/** Décodage à 8 kHz : assez pour une onde, environ 60 Mo de mémoire pour 15 minutes. */
const ANALYSIS_SAMPLE_RATE = 8000;

export const FILE_ACCEPT = '.mp3,.m4a,audio/mpeg,audio/mp4';

/** Le premier problème d'un fichier visible sans le lire, ou null. */
export function checkFile(file: File): string | null {
  if (!ACCEPTED_EXTENSIONS.test(file.name) && !ACCEPTED_TYPES.has(file.type)) {
    return 'Format refusé : MP3 ou AAC (.m4a) seulement';
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return 'Fichier trop volumineux : 50 Mo au plus';
  }
  return null;
}

/**
 * 1000 pics entre 0 et 1, arrondis au centième (ADR 0012) : pour chaque tranche, l'échantillon
 * le plus fort de tous les canaux ; puis tout est rapporté au plus fort du morceau.
 */
export function computePeaks(channels: readonly Float32Array[], count = PEAK_COUNT): number[] {
  const length = Math.max(0, ...channels.map((channel) => channel.length));
  const peaks = new Array<number>(count).fill(0);
  if (length === 0) {
    return peaks;
  }
  for (let index = 0; index < count; index++) {
    const start = Math.floor((index * length) / count);
    const end = Math.max(start + 1, Math.floor(((index + 1) * length) / count));
    let loudest = 0;
    for (const channel of channels) {
      for (let sample = start; sample < end && sample < channel.length; sample++) {
        loudest = Math.max(loudest, Math.abs(channel[sample] ?? 0));
      }
    }
    peaks[index] = loudest;
  }
  const max = Math.max(...peaks);
  return peaks.map((peak) => (max > 0 ? Math.round((peak / max) * 100) / 100 : 0));
}

export interface AudioAnalysis {
  durationSeconds: number;
  peaks: number[];
}

/**
 * Décode le fichier une fois, dans le navigateur, pour la durée et les pics (ADR 0012). Null si
 * l'appareil n'y arrive pas : le dépôt continue sans pics, le serveur lit lui-même la durée.
 */
export async function analyzeAudio(file: File): Promise<AudioAnalysis | null> {
  if (typeof OfflineAudioContext === 'undefined') {
    return null;
  }
  try {
    const context = new OfflineAudioContext(1, 1, ANALYSIS_SAMPLE_RATE);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    return { durationSeconds: buffer.duration, peaks: computePeaks(channels) };
  } catch {
    return null;
  }
}
