import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import type { Logger } from 'pino';
import { contractEnum } from '../api/contract.js';
import { mongoose } from '../database.js';
import { AccountModel } from '../modules/identity/account.model.js';
import { registerAccount } from '../modules/identity/accounts.service.js';
import { AttestationModel } from '../modules/portfolio/attestation.model.js';
import { audioStorage } from '../modules/portfolio/audio-storage.js';
import { TrackModel } from '../modules/portfolio/track.model.js';
import { saveOwnProfile, type ProfileUpdate } from '../modules/profile/profiles.service.js';
import type { DemoSound } from './demo-sounds.js';

/**
 * Jeu de démonstration (dev seulement) : une dizaine de musiciens de la Côte d'Azur, leurs
 * pistes avec légendes, certaines privées, réparties sur trois semaines. Il rend jouable le
 * scénario de démonstration (PRODUCT.md) : une bassiste trouve un guitariste blues à Nice.
 */

export const DEMO_PASSWORD = 'une phrase de passe assez longue';
export const TEST_ACCOUNT = { email: 'test@listenin.dev', password: 'listenin-test-2026' };

interface DemoTrack {
  title: string;
  role: string;
  members: boolean;
  caption?: string;
  credits?: string;
  /** Il y a combien d'heures. */
  hoursAgo: number;
}

export interface DemoMusician {
  email: string;
  password?: string;
  profile: ProfileUpdate;
  tracks: DemoTrack[];
}

const profile = (
  name: string,
  instruments: string[],
  genres: string[],
  city: string,
  bio: string,
  contact: string | null = null,
) => ({ name, instruments, genres, city, bio, contact }) as ProfileUpdate;

export const DEMO_MUSICIANS: DemoMusician[] = [
  {
    email: TEST_ACCOUNT.email,
    password: TEST_ACCOUNT.password,
    profile: profile(
      'Test ListenIn',
      ['electric-guitar', 'lead-vocals'],
      ['rock', 'blues'],
      'Nice',
      'Compte de test pour essayer ListenIn.',
    ),
    tracks: [
      {
        title: 'Riff du matin',
        role: 'electric-guitar',
        members: true,
        caption: 'Premier essai sur ListenIn !',
        hoursAgo: 30,
      },
      { title: 'Maquette privée', role: 'lead-vocals', members: false, hoursAgo: 5 },
    ],
  },
  {
    email: 'jimi.leclerc@example.com',
    profile: profile(
      'Jimi Leclerc',
      ['electric-guitar'],
      ['blues', 'rock'],
      'Nice',
      'Guitariste blues, je cherche un groupe pour jouer en live.',
      'https://instagram.com/jimi.blues',
    ),
    tracks: [
      {
        title: 'Blues du dimanche',
        role: 'electric-guitar',
        members: true,
        caption: 'Je cherche une section rythmique pour des concerts au printemps.',
        credits: 'Batterie : boîte à rythmes',
        hoursAgo: 3,
      },
      { title: 'Slow à la Promenade', role: 'electric-guitar', members: true, hoursAgo: 52 },
      { title: 'Impro en open tuning', role: 'electric-guitar', members: false, hoursAgo: 80 },
    ],
  },
  {
    email: 'ada.lovelace@example.com',
    profile: profile(
      'Ada Lovelace',
      ['bass-guitar'],
      ['blues', 'funk'],
      'Nice',
      'Bassiste, groove avant tout.',
      'ada@example.com',
    ),
    tracks: [
      {
        title: 'Ligne de basse funk',
        role: 'bass-guitar',
        members: true,
        caption: 'Une ligne pour un futur morceau, qui veut poser une guitare dessus ?',
        hoursAgo: 20,
      },
      { title: 'Walking bass', role: 'bass-guitar', members: true, hoursAgo: 120 },
    ],
  },
  {
    email: 'nina.simone@example.com',
    profile: profile(
      'Nina Simone',
      ['piano', 'lead-vocals'],
      ['jazz', 'soul'],
      'Nice',
      'Pianiste et chanteuse de jazz.',
    ),
    tracks: [
      {
        title: 'Nuit sur la Promenade',
        role: 'piano',
        members: true,
        caption: 'Enregistré en live hier soir au Shapko. Je cherche un batteur pour la suite !',
        credits: 'Contrebasse : Ada',
        hoursAgo: 1,
      },
      { title: 'Standard en mi bémol', role: 'piano', members: true, hoursAgo: 200 },
    ],
  },
  {
    email: 'max.roach@example.com',
    profile: profile(
      'Max Roach',
      ['drums', 'percussion'],
      ['jazz', 'funk'],
      'Antibes',
      'Batteur jazz et funk, dispo pour des sessions.',
    ),
    tracks: [
      {
        title: 'Groove en sept temps',
        role: 'drums',
        members: true,
        caption: 'Session de répétition, son brut.',
        hoursAgo: 8,
      },
      { title: 'Solo de batterie', role: 'drums', members: true, hoursAgo: 300 },
    ],
  },
  {
    email: 'lea.martin@example.com',
    profile: profile(
      'Léa Martin',
      ['violin', 'viola'],
      ['classical', 'folk'],
      'Cannes',
      'Violoniste, du classique au folk.',
    ),
    tracks: [
      { title: 'Valse pour violon seul', role: 'violin', members: true, hoursAgo: 40 },
      { title: 'Air folk', role: 'violin', members: false, hoursAgo: 60 },
    ],
  },
  {
    email: 'karim.benali@example.com',
    profile: profile(
      'Karim Benali',
      ['oud', 'percussion'],
      ['rai', 'world'],
      'Grasse',
      'Oud et percussions, musiques du monde.',
    ),
    tracks: [
      {
        title: 'Taqsim du soir',
        role: 'oud',
        members: true,
        caption: 'Improvisation au oud, prise en une fois.',
        hoursAgo: 14,
      },
    ],
  },
  {
    email: 'sofia.rossi@example.com',
    profile: profile('Sofia Rossi', ['saxophone'], ['jazz'], 'Menton', 'Saxophoniste ténor.'),
    tracks: [
      { title: 'Ballade pour ténor', role: 'saxophone', members: true, hoursAgo: 26 },
      { title: 'Chorus sur Autumn', role: 'saxophone', members: true, hoursAgo: 400 },
    ],
  },
  {
    email: 'tom.durand@example.com',
    profile: profile(
      'Tom Durand',
      ['synthesizer', 'production'],
      ['electronic', 'house'],
      'Antibes',
      'Producteur électro.',
    ),
    tracks: [
      {
        title: 'Nappe analogique',
        role: 'synthesizer',
        members: true,
        caption: 'Je cherche une voix pour ce morceau.',
        hoursAgo: 6,
      },
    ],
  },
  {
    email: 'ines.moreau@example.com',
    profile: profile(
      'Inès Moreau',
      ['acoustic-guitar', 'lead-vocals'],
      ['folk', 'chanson'],
      'Cannes',
      'Chanteuse folk, guitare acoustique.',
    ),
    tracks: [{ title: 'Chanson pour Cannes', role: 'lead-vocals', members: true, hoursAgo: 72 }],
  },
  {
    email: 'hugo.petit@example.com',
    profile: profile(
      'Hugo Petit',
      ['dj', 'beatmaking'],
      ['hip-hop'],
      'Nice',
      'Beatmaker, j’envoie des prods.',
    ),
    tracks: [
      { title: 'Prod boom bap', role: 'beatmaking', members: true, hoursAgo: 10 },
      { title: 'Prod en cours', role: 'beatmaking', members: false, hoursAgo: 2 },
    ],
  },
  // Neuf musiciens de plus (jeu de démonstration étoffé) : initiales, sans photo.
  {
    email: 'yasmine.haddad@example.com',
    profile: profile(
      'Yasmine Haddad',
      ['lead-vocals', 'backing-vocals'],
      ['soul', 'rnb'],
      'Nice',
      'Chanteuse soul, chœurs en studio et sur scène.',
    ),
    tracks: [
      {
        title: 'Chœurs pour un refrain',
        role: 'backing-vocals',
        members: true,
        caption: 'Trois voix superposées, enregistrées chez moi.',
        hoursAgo: 9,
      },
    ],
  },
  {
    email: 'lucas.bernard@example.com',
    profile: profile(
      'Lucas Bernard',
      ['trumpet'],
      ['jazz', 'latin'],
      'Antibes',
      'Trompettiste, section cuivres et salsa.',
    ),
    tracks: [{ title: 'Solo de trompette', role: 'trumpet', members: true, hoursAgo: 40 }],
  },
  {
    email: 'chloe.lambert@example.com',
    profile: profile(
      'Chloé Lambert',
      ['double-bass'],
      ['jazz', 'blues'],
      'Menton',
      'Contrebassiste, swing et blues.',
    ),
    tracks: [{ title: 'Walking en ré', role: 'double-bass', members: true, hoursAgo: 55 }],
  },
  {
    email: 'mehdi.kaci@example.com',
    profile: profile(
      'Mehdi Kaci',
      ['mc'],
      ['hip-hop', 'rai'],
      'Nice',
      'MC, textes en français et en arabe.',
    ),
    tracks: [
      {
        title: 'Couplet sur la Prom',
        role: 'mc',
        members: true,
        caption: 'Écrit face à la mer, il manque une prod.',
        hoursAgo: 4,
      },
    ],
  },
  {
    email: 'julie.fontaine@example.com',
    profile: profile(
      'Julie Fontaine',
      ['cello'],
      ['classical', 'film-score'],
      'Grasse',
      'Violoncelliste, musique de chambre et musique de film.',
    ),
    tracks: [{ title: 'Suite pour violoncelle', role: 'cello', members: true, hoursAgo: 90 }],
  },
  {
    email: 'antoine.girard@example.com',
    profile: profile(
      'Antoine Girard',
      ['drums'],
      ['rock', 'metal'],
      'Cannes',
      'Batteur rock, double pédale.',
    ),
    tracks: [{ title: 'Groove double pédale', role: 'drums', members: true, hoursAgo: 18 }],
  },
  {
    email: 'sarah.cohen@example.com',
    profile: profile(
      'Sarah Cohen',
      ['piano', 'composition'],
      ['film-score', 'classical'],
      'Monaco',
      'Pianiste et compositrice pour l’image.',
    ),
    tracks: [
      {
        title: 'Thème pour un court-métrage',
        role: 'composition',
        members: true,
        caption: 'Composé pour un court-métrage tourné à Monaco.',
        hoursAgo: 28,
      },
    ],
  },
  {
    email: 'nicolas.blanc@example.com',
    profile: profile(
      'Nicolas Blanc',
      ['sound-engineering', 'production'],
      ['electronic', 'pop'],
      'Nice',
      'Ingénieur du son, mixage et mastering.',
    ),
    tracks: [
      { title: 'Avant, après mixage', role: 'sound-engineering', members: true, hoursAgo: 12 },
      { title: 'Mix en cours', role: 'sound-engineering', members: false, hoursAgo: 1 },
    ],
  },
  {
    email: 'amina.diallo@example.com',
    profile: profile(
      'Amina Diallo',
      ['djembe', 'percussion'],
      ['afrobeats', 'world'],
      'Antibes',
      'Percussionniste, djembé et rythmes d’Afrique de l’Ouest.',
    ),
    tracks: [{ title: 'Rythmes de Casamance', role: 'djembe', members: true, hoursAgo: 33 }],
  },
];

const SHORT_MP3 = new URL('../../test/fixtures/audio/short.mp3', import.meta.url);
/** Une trame répétée du petit MP3 de test dure 2,16 s. */
const FRAME_SECONDS = 2.16;

/** Pics pseudo-aléatoires mais stables pour un même titre : une onde crédible pour la démo. */
function peaksFor(title: string): number[] {
  let seed = [...title].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return Array.from({ length: 1000 }, (_, i) => {
    const envelope = 0.45 + 0.4 * Math.abs(Math.sin(i / 90)) + 0.15 * Math.sin(i / 17);
    return Math.round(Math.min(1, Math.max(0.05, envelope * (0.6 + 0.4 * random()))) * 100) / 100;
  });
}

/** Refuse toute base qui n'est pas locale : ce script vide la base qu'on lui donne. */
export function assertLocal(uri: string): void {
  const host = /^mongodb:\/\/(?:[^@/]*@)?([^/:,]+)/.exec(uri)?.[1];
  if (!host || !['127.0.0.1', 'localhost'].includes(host)) {
    throw new Error(
      'Jeu de démonstration refusé : la base doit être locale (127.0.0.1 ou localhost).',
    );
  }
}

/**
 * Ce script écrit sans passer par le contrat : il vérifie lui-même chaque code contre les
 * listes fermées (ADR 0011), pour ne jamais créer de données que l'API refuserait de servir.
 */
function assertCodes(): void {
  const instruments = new Set(contractEnum('Instrument'));
  const genres = new Set(contractEnum('Genre'));
  for (const musician of DEMO_MUSICIANS) {
    const codes = [
      ...musician.profile.instruments.map((code) => [code, instruments] as const),
      ...musician.tracks.map((track) => [track.role, instruments] as const),
      ...musician.profile.genres.map((code) => [code, genres] as const),
    ];
    for (const [code, allowed] of codes) {
      if (!allowed.has(code)) {
        throw new Error(`Code inconnu du contrat dans le jeu de démonstration : ${code}`);
      }
    }
  }
}

/** Vide la base puis la remplit. Renvoie le nombre de musiciens et de pistes créés. */
/** Le son d'une piste de démonstration : un vrai son en rotation, sinon le petit fichier répété. */
function demoAudio(
  sounds: readonly DemoSound[],
  frames: Buffer,
  trackNumber: number,
): { content: Buffer; durationSeconds: number; peaks: number[] | null } {
  const sound = sounds[trackNumber % Math.max(1, sounds.length)];
  if (sound) {
    return { content: sound.content, durationSeconds: sound.durationSeconds, peaks: sound.peaks };
  }
  // Des durées variées (entre 30 s et 1 min 30 environ) avec le même petit fichier répété.
  const repeats = 14 + ((trackNumber * 7) % 28);
  return {
    content: Buffer.concat(Array<Buffer>(repeats).fill(frames)),
    durationSeconds: Math.round(repeats * FRAME_SECONDS * 100) / 100,
    peaks: null,
  };
}

/**
 * Crée un musicien de démonstration : compte, profil, pistes avec leur son et leur attestation.
 * `firstTrackNumber` place ses pistes dans la rotation des sons. Rend le nombre de pistes créées.
 */
export async function createDemoMusician(
  musician: DemoMusician,
  logger: Logger,
  sounds: readonly DemoSound[],
  firstTrackNumber: number,
): Promise<number> {
  const frames = readFileSync(SHORT_MP3);
  const now = Date.now();
  let count = 0;
  const account = await registerAccount(
    {
      name: musician.profile.name,
      email: musician.email,
      password: musician.password ?? DEMO_PASSWORD,
    },
    logger,
  );
  const accountId = new mongoose.Types.ObjectId(account.id);
  await saveOwnProfile(accountId, musician.profile);

  for (const track of musician.tracks) {
    const audio = demoAudio(sounds, frames, firstTrackNumber + count);
    const stored = await audioStorage.current.save(Readable.from([audio.content]), 'audio/mpeg');
    const createdAt = new Date(now - track.hoursAgo * 3600 * 1000);
    const [created] = await TrackModel.create(
      [
        {
          ownerId: accountId,
          title: track.title,
          role: track.role,
          credits: track.credits ?? '',
          caption: track.caption ?? '',
          visibility: track.members ? 'members' : 'private',
          audio: {
            fileId: stored.id,
            contentType: 'audio/mpeg',
            size: stored.size,
            durationSeconds: audio.durationSeconds,
          },
          peaks: audio.peaks ?? peaksFor(track.title),
          createdAt,
          updatedAt: createdAt,
        },
      ],
      { timestamps: false },
    );
    await AttestationModel.create({
      memberId: accountId,
      trackId: created!._id,
      trackTitle: track.title,
      attestedAt: createdAt,
    });
    count++;
  }
  return count;
}

/**
 * Vide la base locale et la remplit avec le jeu de démonstration. `sounds` : de vrais MP3 (dossier
 * `sounds/`, voir `loadDemoSounds`), répartis en rotation sur les pistes ; sans eux, le petit
 * fichier de test répété et une onde inventée.
 */
export async function seedDemo(
  logger: Logger,
  sounds: readonly DemoSound[] = [],
): Promise<{ musicians: number; tracks: number }> {
  assertCodes();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Base de données non connectée');
  }
  const collections = await db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));

  let tracks = 0;
  for (const musician of DEMO_MUSICIANS) {
    tracks += await createDemoMusician(musician, logger, sounds, tracks);
  }
  return { musicians: DEMO_MUSICIANS.length, tracks };
}

/**
 * Remplace le son des pistes de démonstration d'une base déjà remplie, sans rien effacer d'autre
 * (likes, commentaires, publications, messages) : `npm run seed:demo-audio`. Les pistes déposées
 * à la main ne sont pas touchées. Rend le nombre de pistes changées.
 */
export async function replaceDemoAudio(sounds: readonly DemoSound[]): Promise<number> {
  if (sounds.length === 0) {
    return 0;
  }
  let replaced = 0;
  let trackNumber = 0;
  for (const musician of DEMO_MUSICIANS) {
    const account = await AccountModel.findOne({ email: musician.email }, { _id: 1 }).lean<{
      _id: mongoose.Types.ObjectId;
    }>();
    for (const demo of musician.tracks) {
      const sound = sounds[trackNumber++ % sounds.length]!;
      const track = account
        ? await TrackModel.findOne({ ownerId: account._id, title: demo.title })
        : null;
      if (!track) {
        continue;
      }
      const previous = track.audio.fileId;
      const stored = await audioStorage.current.save(Readable.from([sound.content]), 'audio/mpeg');
      track.audio = {
        fileId: new mongoose.Types.ObjectId(stored.id),
        contentType: 'audio/mpeg',
        size: stored.size,
        durationSeconds: sound.durationSeconds,
      };
      track.peaks = sound.peaks;
      await track.save({ timestamps: false });
      await audioStorage.current.remove(previous.toString());
      replaced++;
    }
  }
  return replaced;
}
