// Interface publique du module Profil : les autres modules n'importent que ce fichier (MAI-3).
import { mongoose } from '../../database.js';
import { ProfileModel } from './profile.model.js';

export async function createProfile(
  accountId: mongoose.Types.ObjectId,
  name: string,
): Promise<void> {
  await ProfileModel.create({ accountId, name });
}

/** Le nom affiché d'un membre, ou null si son profil n'existe pas. */
export async function findProfileName(accountId: mongoose.Types.ObjectId): Promise<string | null> {
  const profile = await ProfileModel.findOne({ accountId }, { name: 1 }).lean();
  return profile?.name ?? null;
}

/** Le nom affiché d'un membre et la version de sa photo (ADR 0020), ou null sans profil. */
export async function findProfileIdentity(
  accountId: mongoose.Types.ObjectId,
): Promise<{ name: string; photoVersion: string | null } | null> {
  const profile = await ProfileModel.findOne({ accountId }, { name: 1, photoVersion: 1 }).lean();
  return profile ? { name: profile.name, photoVersion: profile.photoVersion ?? null } : null;
}

/** Ce que le fil « Découvrir » montre d'un musicien (story 10), avec sa photo (ADR 0020). */
export interface MusicianSummary {
  name: string;
  photoVersion: string | null;
  city: string;
  instruments: string[];
  genres: string[];
}

/** Les musiciens de ces comptes, en une seule requête ; un compte sans profil est absent. */
export async function findMusicians(
  accountIds: mongoose.Types.ObjectId[],
): Promise<Map<string, MusicianSummary>> {
  const profiles = await ProfileModel.find(
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    { accountId: mongoose.trusted({ $in: accountIds }) },
    { accountId: 1, name: 1, photoVersion: 1, city: 1, instruments: 1, genres: 1 },
  ).lean();
  return new Map(
    profiles.map((profile) => [
      profile.accountId.toString(),
      {
        name: profile.name,
        photoVersion: profile.photoVersion ?? null,
        city: profile.city,
        instruments: profile.instruments,
        genres: profile.genres,
      },
    ]),
  );
}
