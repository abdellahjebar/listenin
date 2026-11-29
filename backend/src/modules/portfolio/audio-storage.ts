import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { mongoose } from '../../database.js';

/** Un fichier audio enregistré : son identifiant, sa taille et ses premiers octets. */
export interface StoredAudio {
  id: string;
  size: number;
  /** Les premiers octets, pour reconnaître le format à son contenu (SEC-6). */
  head: Buffer;
}

/**
 * Stockage des fichiers audio (POR-3) : le domaine ne connaît que cette interface. GridFS en est
 * la seule réalisation aujourd'hui (ADR 0005) ; un stockage objet pourrait la remplacer.
 */
export interface AudioStorage {
  /** Enregistre le flux, en comptant sa taille et en gardant ses premiers octets. */
  save(input: Readable, contentType: string): Promise<StoredAudio>;
  /** Lit le fichier, en entier ou de `start` à `end` exclu. */
  read(id: string, range?: { start: number; end: number }): Readable;
  remove(id: string): Promise<void>;
}

/** Octets gardés pour reconnaître le format : ce que lit file-type au plus. */
const HEAD_BYTES = 4100;

/** Garde les premiers octets et compte la taille, sans retenir le reste en mémoire. */
class HeadAndSize extends Transform {
  size = 0;
  private readonly parts: Buffer[] = [];
  private kept = 0;

  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: () => void): void {
    this.size += chunk.length;
    if (this.kept < HEAD_BYTES) {
      const part = chunk.subarray(0, HEAD_BYTES - this.kept);
      this.parts.push(part);
      this.kept += part.length;
    }
    this.push(chunk);
    done();
  }

  head(): Buffer {
    return Buffer.concat(this.parts);
  }
}

function bucket(): mongoose.mongo.GridFSBucket {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Base de données non connectée');
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: 'audio' });
}

export const gridFsAudioStorage: AudioStorage = {
  async save(input, contentType) {
    const meter = new HeadAndSize();
    const upload = bucket().openUploadStream('audio', { metadata: { contentType } });
    try {
      await pipeline(input, meter, upload);
    } catch (error) {
      // Un envoi interrompu ne laisse pas de morceaux orphelins.
      await upload.abort().catch(() => undefined);
      throw error;
    }
    return { id: upload.id.toString(), size: meter.size, head: meter.head() };
  },

  read(id, range) {
    return bucket().openDownloadStream(new mongoose.Types.ObjectId(id), range);
  },

  async remove(id) {
    await bucket().delete(new mongoose.Types.ObjectId(id));
  },
};

/** Le stockage utilisé par le module ; les tests le remplacent pour simuler une panne. */
export const audioStorage = { current: gridFsAudioStorage };
