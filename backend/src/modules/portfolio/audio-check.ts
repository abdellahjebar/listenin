import { fileTypeFromBuffer } from 'file-type';
import { parseStream } from 'music-metadata';
import { ApiError } from '../../middleware/errors.js';
import type { AudioStorage, StoredAudio } from './audio-storage.js';

/** 15 minutes (ADR 0012). */
export const MAX_AUDIO_SECONDS = 15 * 60;

export interface CheckedAudio {
  contentType: 'audio/mpeg' | 'audio/mp4';
  durationSeconds: number;
}

/** Type reconnu par file-type, et codec attendu à l'intérieur (un .m4a peut contenir de l'ALAC). */
const ACCEPTED: Record<string, { contentType: CheckedAudio['contentType']; codec: RegExp }> = {
  'audio/mpeg': { contentType: 'audio/mpeg', codec: /Layer 3$/ },
  'audio/x-m4a': { contentType: 'audio/mp4', codec: /AAC/ },
  'audio/mp4': { contentType: 'audio/mp4', codec: /AAC/ },
};

const unsupported = () =>
  new ApiError(400, 'UnsupportedAudioFormat', 'Format refusé : MP3 ou AAC (.m4a) seulement');

/**
 * Vérifie un fichier par son contenu (SEC-6, ADR 0012), jamais par son nom ni par le type
 * annoncé : file-type reconnaît le conteneur à ses premiers octets, music-metadata lit le codec
 * et la durée sans décoder le son. La durée retenue est celle-ci, pas celle du navigateur.
 */
export async function checkAudio(storage: AudioStorage, file: StoredAudio): Promise<CheckedAudio> {
  const type = await fileTypeFromBuffer(file.head);
  const accepted = type ? ACCEPTED[type.mime] : undefined;
  if (!type || !accepted) {
    throw unsupported();
  }

  const stream = storage.read(file.id);
  let format;
  try {
    ({ format } = await parseStream(
      stream,
      { size: file.size, mimeType: type.mime },
      { duration: true, skipCovers: true },
    ));
  } catch {
    throw unsupported();
  } finally {
    stream.destroy();
  }

  if (!format.codec || !accepted.codec.test(format.codec) || format.lossless) {
    throw unsupported();
  }
  if (!format.duration || format.duration <= 0) {
    throw unsupported();
  }
  if (format.duration > MAX_AUDIO_SECONDS) {
    throw new ApiError(400, 'AudioTooLong', 'Morceau trop long : 15 minutes au plus');
  }
  return {
    contentType: accepted.contentType,
    durationSeconds: Math.round(format.duration * 100) / 100,
  };
}
