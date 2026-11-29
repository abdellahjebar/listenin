import { mongoose } from '../../database.js';

/**
 * Attestation de droits, faite à chaque dépôt (invariant 4) : qui, quelle piste, quand.
 * Conservée même après la suppression de la piste, comme preuve ; jamais renvoyée à un autre
 * membre que son auteur (F3).
 */
export interface AttestationDocument {
  memberId: mongoose.Types.ObjectId;
  trackId: mongoose.Types.ObjectId;
  /** Le titre au moment du dépôt : la piste peut être renommée ou supprimée ensuite. */
  trackTitle: string;
  attestedAt: Date;
}

const attestationSchema = new mongoose.Schema<AttestationDocument>({
  memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
  trackId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  trackTitle: { type: String, required: true },
  attestedAt: { type: Date, required: true },
});

export const AttestationModel = mongoose.model<AttestationDocument>(
  'Attestation',
  attestationSchema,
);
