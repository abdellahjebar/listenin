import type { Logger } from 'pino';
import type { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { ApiError } from '../../middleware/errors.js';
import { findProfileIdentity } from '../profile/index.js';
import { AccountModel } from './account.model.js';
import { hashPassword, verifyPassword } from './password.js';
import { createSession, deleteSession } from './sessions.js';

export interface MemberView {
  id: string;
  name: string;
  email: string;
  /** Version de sa photo de profil (ADR 0020), ou null. */
  photoVersion: string | null;
}

/** Une seule erreur pour une adresse inconnue et un mauvais mot de passe (F4). */
const invalidCredentials = () =>
  new ApiError(401, 'InvalidCredentials', 'Adresse e-mail ou mot de passe incorrect');

/**
 * Empreinte factice, vérifiée quand l'adresse est inconnue : la réponse prend alors le même temps
 * qu'avec un mauvais mot de passe, et sa durée ne révèle pas si un compte existe.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword('mot de passe factice jamais utilisé'));

/**
 * Connexion (story 2) : vérifie les identifiants, supprime la session que le navigateur avait
 * peut-être déjà, puis en ouvre une nouvelle, avec un nouveau numéro (contre la fixation).
 */
export async function logIn(
  credentials: { email: string; password: string },
  previousToken: string | undefined,
  logger: Logger,
): Promise<{ member: MemberView; sessionToken: string }> {
  const account = await AccountModel.findOne({ email: credentials.email.trim().toLowerCase() });

  if (!account) {
    await verifyPassword(credentials.password, await getDummyHash());
    throw invalidCredentials();
  }
  if (!(await verifyPassword(credentials.password, account.passwordHash))) {
    throw invalidCredentials();
  }

  if (previousToken) {
    await endSession(previousToken, logger);
  }
  const sessionToken = await createSession(account._id);
  const member = await describeMember(account._id, logger);
  return { member, sessionToken };
}

/** Le membre tel que l'application web le voit : identifiant, nom, adresse, photo. */
export async function describeMember(
  accountId: mongoose.Types.ObjectId,
  logger: Logger,
): Promise<MemberView> {
  const account = await AccountModel.findById(accountId, { email: 1 }).lean();
  if (!account) {
    throw new Error('Session rattachée à un compte inexistant');
  }
  const identity = await findProfileIdentity(accountId);
  if (identity === null) {
    // Possible si le serveur s'est arrêté entre la création du compte et celle du profil.
    // La story 3 recréera le profil ; en attendant, le membre reste utilisable.
    logger.warn({ accountId: accountId.toString() }, 'Compte sans profil');
  }
  return {
    id: accountId.toString(),
    name: identity?.name ?? '',
    email: account.email,
    photoVersion: identity?.photoVersion ?? null,
  };
}

export async function logOut(token: string | undefined, logger: Logger): Promise<void> {
  if (token) {
    await endSession(token, logger);
  }
}

/**
 * Supprime la session et l'annonce (SessionEnded) : les connexions longues ouvertes avec elle
 * (flux d'événements, ADR 0015) se ferment aussitôt, sans attendre leur prochaine vérification.
 */
async function endSession(token: string, logger: Logger): Promise<void> {
  const sessionId = await deleteSession(token);
  if (sessionId) {
    await publish('SessionEnded', { sessionId }, logger);
  }
}
