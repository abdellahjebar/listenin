import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { ApiError } from '../../middleware/errors.js';
import { ProfileModel, SEARCH_COLLATION, type ProfileDocument } from './profile.model.js';

export type ProfileView = components['schemas']['Profile'];
export type ProfileUpdate = components['schemas']['ProfileUpdate'];
export type MusicianPage = components['schemas']['MusicianPage'];

/** Le profil tel que le contrat le décrit ; memberId est l'identifiant du compte. */
function toView(profile: ProfileDocument): ProfileView {
  return {
    memberId: profile.accountId.toString(),
    name: profile.name,
    photoVersion: profile.photoVersion ?? null,
    instruments: profile.instruments as ProfileView['instruments'],
    genres: profile.genres as ProfileView['genres'],
    city: profile.city,
    bio: profile.bio,
    contact: profile.contact,
    joinedAt: profile.createdAt.toISOString(),
  };
}

/** Mon profil ; 404 ProfileMissing s'il manque (arrêt brutal pendant l'inscription). */
export async function getOwnProfile(accountId: mongoose.Types.ObjectId): Promise<ProfileView> {
  const profile = await ProfileModel.findOne({ accountId }).lean();
  if (!profile) {
    throw new ApiError(404, 'ProfileMissing', 'Profil à compléter');
  }
  return toView(profile);
}

/** Enregistre mon profil, ou le crée s'il manque (A4 : seulement le sien, aucune autre route). */
export async function saveOwnProfile(
  accountId: mongoose.Types.ObjectId,
  update: ProfileUpdate,
): Promise<ProfileView> {
  const profile = await ProfileModel.findOneAndUpdate(
    { accountId },
    {
      $set: {
        name: update.name,
        instruments: update.instruments,
        genres: update.genres,
        city: update.city,
        bio: update.bio,
        contact: update.contact,
      },
    },
    {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
      setDefaultsOnInsert: true,
      lean: true,
    },
  );
  if (!profile) {
    // Impossible avec upsert ; vérifié pour le typage plutôt que supposé.
    throw new Error('Profil non enregistré malgré upsert');
  }
  return toView(profile);
}

/** Le profil d'un membre (A6, A7) ; 404 s'il n'existe pas. */
export async function getMemberProfile(memberId: string): Promise<ProfileView> {
  const profile = await ProfileModel.findOne({
    accountId: new mongoose.Types.ObjectId(memberId),
  }).lean();
  if (!profile) {
    throw new ApiError(404, 'NotFound', 'Ressource inconnue');
  }
  return toView(profile);
}

export interface MusicianSearch {
  instrument?: string;
  genre?: string;
  city?: string;
  page: number;
  pageSize: number;
}

/**
 * Les musiciens qui remplissent tous les critères donnés (story 11, A16), triés par nom, sans
 * celui qui cherche. Comparaison sans casse ni accents, servie par les index de même collation
 * (PERF-2).
 */
export async function searchMusicians(
  viewerId: mongoose.Types.ObjectId,
  search: MusicianSearch,
): Promise<MusicianPage> {
  const city = search.city?.trim();
  if (!search.instrument && !search.genre && !city) {
    throw new ApiError(400, 'CriteriaRequired', 'Au moins un critère : instrument, genre ou ville');
  }
  const filter: mongoose.mongo.Filter<ProfileDocument> = {
    // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
    accountId: mongoose.trusted({ $ne: viewerId }),
    ...(search.instrument ? { instruments: search.instrument } : {}),
    ...(search.genre ? { genres: search.genre } : {}),
    ...(city ? { city } : {}),
  };
  const [profiles, total] = await Promise.all([
    ProfileModel.find(filter)
      .collation(SEARCH_COLLATION)
      .sort({ name: 1, _id: 1 })
      .skip((search.page - 1) * search.pageSize)
      .limit(search.pageSize)
      .lean(),
    ProfileModel.countDocuments(filter).collation(SEARCH_COLLATION),
  ]);
  return {
    items: profiles.map((profile) => ({
      memberId: profile.accountId.toString(),
      name: profile.name,
      photoVersion: profile.photoVersion ?? null,
      city: profile.city,
      instruments: profile.instruments as ProfileView['instruments'],
      genres: profile.genres as ProfileView['genres'],
    })),
    page: search.page,
    pageSize: search.pageSize,
    total,
  };
}
