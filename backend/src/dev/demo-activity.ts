import type { Logger } from 'pino';
import { mongoose } from '../database.js';
import { AccountModel } from '../modules/identity/account.model.js';
import { CommentModel } from '../modules/interactions/comment.model.js';
import { addComment } from '../modules/interactions/comments.service.js';
import { wireInteractions } from '../modules/interactions/index.js';
import { LikeModel } from '../modules/interactions/like.model.js';
import { like } from '../modules/interactions/likes.service.js';
import { ConversationModel, pairKeyOf } from '../modules/messaging/conversation.model.js';
import {
  acceptConversation,
  ignoreConversation,
  sendMessage,
  writeToMember,
} from '../modules/messaging/conversations.service.js';
import { wireNotifications } from '../modules/notifications/index.js';
import { TrackModel } from '../modules/portfolio/track.model.js';
import { PostModel } from '../modules/posts/post.model.js';
import { createPost } from '../modules/posts/posts.service.js';
import type { DemoSound } from './demo-sounds.js';
import { createDemoMusician, DEMO_MUSICIANS, TEST_ACCOUNT } from './seed-demo.js';

type Id = mongoose.Types.ObjectId;

/** Un membre, par le début de son adresse (`max.roach`), ou `test` pour le compte de test. */
type Who = string;

interface DemoPost {
  by: Who;
  body: string;
  hoursAgo: number;
}

/** Une cible : une piste (propriétaire et titre) ou une publication (auteur et début du texte). */
type Target = { track: [Who, string] } | { post: [Who, string] };

interface DemoConversation {
  from: Who;
  to: Who;
  /** Le premier message ouvre la demande ; les suivants alternent, en commençant par `to`. */
  lines: string[];
  status: 'accepted' | 'pending' | 'ignored';
}

const POSTS: DemoPost[] = [
  {
    by: 'max.roach',
    body: 'Cherche contrebassiste pour un trio jazz à Antibes, répétitions le mardi soir.',
    hoursAgo: 20,
  },
  {
    by: 'nina.simone',
    body: 'Concert solo vendredi soir au Shapko, à Nice. Piano, voix, et quelques standards revisités.',
    hoursAgo: 30,
  },
  {
    by: 'yasmine.haddad',
    body: 'Disponible pour des chœurs en studio en décembre. Soul, R&B, gospel.',
    hoursAgo: 8,
  },
  {
    by: 'antoine.girard',
    body: 'Notre groupe de rock cherche un guitariste rythmique. Répétitions à Cannes, compos en anglais.',
    hoursAgo: 15,
  },
  {
    by: 'sarah.cohen',
    body: 'Je compose la musique d’un court-métrage tourné à Monaco. Je cherche un violoncelle et une trompette pour l’enregistrement.',
    hoursAgo: 26,
  },
  {
    by: 'hugo.petit',
    body: 'Nouvelle prod boom bap terminée, 90 BPM. Qui pose un couplet dessus ?',
    hoursAgo: 6,
  },
  {
    by: 'nicolas.blanc',
    body: 'Mixage et mastering à prix réduit pour les maquettes de musiciens de la région ce mois-ci.',
    hoursAgo: 48,
  },
  {
    by: 'amina.diallo',
    body: 'Atelier de percussions africaines ouvert à tous, samedi à Antibes. Venez avec votre djembé !',
    hoursAgo: 36,
  },
  {
    by: 'lucas.bernard',
    body: 'Section cuivres pour mariages et soirées : trompette, saxophone, trombone. Côte d’Azur.',
    hoursAgo: 70,
  },
  {
    by: 'ines.moreau',
    body: 'Scène ouverte acoustique le 12 décembre au Palais, à Cannes. Il reste trois créneaux.',
    hoursAgo: 11,
  },
  {
    by: 'mehdi.kaci',
    body: 'Je cherche un beatmaker pour un projet rap et raï. Des sons qui sentent la Méditerranée.',
    hoursAgo: 3,
  },
  {
    by: 'julie.fontaine',
    body: 'Quatuor à cordes cherche un alto pour des concerts de printemps à Grasse.',
    hoursAgo: 95,
  },
  {
    by: 'jimi.leclerc',
    body: 'Jam blues tous les jeudis à Nice. Amenez vos guitares, on fournit les amplis.',
    hoursAgo: 22,
  },
  {
    by: 'tom.durand',
    body: 'Session électro ouverte samedi : synthés modulaires, boîtes à rythmes, venez tester.',
    hoursAgo: 52,
  },
  {
    by: 'karim.benali',
    body: 'Je mélange oud et électronique. Qui veut expérimenter avec moi ?',
    hoursAgo: 60,
  },
];

const LIKES: [Who, Target][] = [
  ['yasmine.haddad', { track: ['test', 'Riff du matin'] }],
  ['antoine.girard', { track: ['test', 'Riff du matin'] }],
  ['mehdi.kaci', { track: ['test', 'Riff du matin'] }],
  ['chloe.lambert', { track: ['max.roach', 'Solo de batterie'] }],
  ['lucas.bernard', { track: ['nina.simone', 'Nuit sur la Promenade'] }],
  ['sarah.cohen', { track: ['nina.simone', 'Nuit sur la Promenade'] }],
  ['julie.fontaine', { track: ['lea.martin', 'Valse pour violon seul'] }],
  ['mehdi.kaci', { track: ['hugo.petit', 'Prod boom bap'] }],
  ['amina.diallo', { track: ['karim.benali', 'Taqsim du soir'] }],
  ['nicolas.blanc', { track: ['tom.durand', 'Nappe analogique'] }],
  ['yasmine.haddad', { track: ['ines.moreau', 'Chanson pour Cannes'] }],
  ['hugo.petit', { track: ['mehdi.kaci', 'Couplet sur la Prom'] }],
  ['nina.simone', { track: ['yasmine.haddad', 'Chœurs pour un refrain'] }],
  ['max.roach', { track: ['chloe.lambert', 'Walking en ré'] }],
  ['jimi.leclerc', { track: ['antoine.girard', 'Groove double pédale'] }],
  ['ada.lovelace', { post: ['max.roach', 'Cherche contrebassiste'] }],
  ['chloe.lambert', { post: ['max.roach', 'Cherche contrebassiste'] }],
  ['jimi.leclerc', { post: ['nina.simone', 'Concert solo'] }],
  ['ines.moreau', { post: ['nina.simone', 'Concert solo'] }],
  ['mehdi.kaci', { post: ['hugo.petit', 'Nouvelle prod'] }],
  ['julie.fontaine', { post: ['sarah.cohen', 'Je compose'] }],
  ['lucas.bernard', { post: ['sarah.cohen', 'Je compose'] }],
  ['karim.benali', { post: ['amina.diallo', 'Atelier de percussions'] }],
  ['yasmine.haddad', { post: ['ines.moreau', 'Scène ouverte'] }],
  ['hugo.petit', { post: ['mehdi.kaci', 'Je cherche un beatmaker'] }],
];

const COMMENTS: [Who, Target, string][] = [
  [
    'chloe.lambert',
    { post: ['max.roach', 'Cherche contrebassiste'] },
    'Je suis contrebassiste à Menton, le mardi me va très bien. Je t’écris !',
  ],
  [
    'ada.lovelace',
    { post: ['max.roach', 'Cherche contrebassiste'] },
    'Je joue plutôt de la basse électrique, mais je connais quelqu’un.',
  ],
  [
    'jimi.leclerc',
    { post: ['nina.simone', 'Concert solo'] },
    'J’y serai ! Tu joues « Feeling Good » ?',
  ],
  [
    'julie.fontaine',
    { post: ['sarah.cohen', 'Je compose'] },
    'Violoncelliste à Grasse, disponible pour l’enregistrement.',
  ],
  ['lucas.bernard', { post: ['sarah.cohen', 'Je compose'] }, 'Et pour la trompette, je suis là.'],
  [
    'mehdi.kaci',
    { post: ['hugo.petit', 'Nouvelle prod'] },
    'Envoie, j’ai un couplet qui attend depuis des semaines.',
  ],
  [
    'hugo.petit',
    { post: ['mehdi.kaci', 'Je cherche un beatmaker'] },
    'J’ai exactement ce qu’il te faut, regarde ma dernière prod.',
  ],
  [
    'yasmine.haddad',
    { track: ['test', 'Riff du matin'] },
    'Ce riff mériterait une voix soul par-dessus !',
  ],
  [
    'antoine.girard',
    { track: ['test', 'Riff du matin'] },
    'Gros son. Tu cherches un batteur pour le développer ?',
  ],
  [
    'sarah.cohen',
    { track: ['nina.simone', 'Nuit sur la Promenade'] },
    'Magnifique toucher, on sent la salle.',
  ],
  [
    'nicolas.blanc',
    { track: ['tom.durand', 'Nappe analogique'] },
    'Si tu veux, je te fais un mix de cette nappe.',
  ],
  [
    'amina.diallo',
    { track: ['karim.benali', 'Taqsim du soir'] },
    'Le oud et le djembé iraient bien ensemble, non ?',
  ],
];

const CONVERSATIONS: DemoConversation[] = [
  {
    from: 'chloe.lambert',
    to: 'max.roach',
    status: 'accepted',
    lines: [
      'Bonjour Max, je suis contrebassiste à Menton. Ton trio m’intéresse.',
      'Super ! Tu peux venir mardi prochain à 20 h ?',
      'Parfait, je serai là. Je prépare quelques standards.',
      'On commence par « Autumn Leaves », à mardi !',
    ],
  },
  {
    from: 'lucas.bernard',
    to: 'sarah.cohen',
    status: 'accepted',
    lines: [
      'Bonjour Sarah, ta musique de court-métrage m’intéresse, je suis trompettiste.',
      'Merci Lucas ! L’enregistrement est prévu le 15 décembre à Monaco.',
      'C’est noté, envoie-moi la partition quand tu peux.',
    ],
  },
  {
    from: 'mehdi.kaci',
    to: 'hugo.petit',
    status: 'accepted',
    lines: [
      'Salut Hugo, ta prod boom bap est lourde. On se fait une session ?',
      'Carrément, viens jeudi au studio.',
    ],
  },
  {
    from: 'antoine.girard',
    to: 'jimi.leclerc',
    status: 'pending',
    lines: ['Salut Jimi, je suis batteur à Cannes, partant pour ta jam du jeudi ?'],
  },
  {
    from: 'nicolas.blanc',
    to: 'nina.simone',
    status: 'ignored',
    lines: ['Bonjour, je propose du mixage à prix réduit, ça vous intéresse ?'],
  },
  {
    from: 'yasmine.haddad',
    to: 'test',
    status: 'pending',
    lines: [
      'Bonjour ! Ton riff m’a donné envie de chanter dessus. On essaie une session voix et guitare ?',
    ],
  },
  {
    from: 'antoine.girard',
    to: 'test',
    status: 'pending',
    lines: ['Salut, je suis batteur à Cannes. Si tu montes un groupe rock, je suis partant !'],
  },
];

/** Ce que l'activité a ajouté ; ce qui existait déjà est laissé tel quel. */
export interface ActivityReport {
  musicians: number;
  posts: number;
  likes: number;
  comments: number;
  conversations: number;
}

/**
 * Ajoute l'activité de démonstration (ADR 0014 à 0019) à une base déjà remplie, sans rien
 * effacer : musiciens manquants, publications, likes, commentaires, conversations. Tout passe par
 * les services de l'application : compteurs, règles et notifications s'appliquent comme en vrai.
 * Relancée, elle n'ajoute rien de plus. Le compte de test ne fait rien lui-même : il reçoit.
 */
export async function applyDemoActivity(
  logger: Logger,
  sounds: readonly DemoSound[] = [],
): Promise<ActivityReport> {
  // Les likes et commentaires tiennent les compteurs, les notifications s'abonnent aux événements.
  wireInteractions();
  wireNotifications();
  const report: ActivityReport = {
    musicians: 0,
    posts: 0,
    likes: 0,
    comments: 0,
    conversations: 0,
  };

  let trackNumber = 0;
  for (const musician of DEMO_MUSICIANS) {
    if (!(await AccountModel.exists({ email: musician.email }))) {
      await createDemoMusician(musician, logger, sounds, trackNumber);
      report.musicians++;
    }
    trackNumber += musician.tracks.length;
  }

  const ids = new Map<Who, Id>();
  const idOf = async (who: Who): Promise<Id> => {
    const email = who === 'test' ? TEST_ACCOUNT.email : `${who}@example.com`;
    let id = ids.get(who);
    if (!id) {
      const account = await AccountModel.findOne({ email }, { _id: 1 }).lean<{ _id: Id }>();
      if (!account) {
        throw new Error(`Compte de démonstration introuvable : ${email}`);
      }
      id = account._id;
      ids.set(who, id);
    }
    return id;
  };

  for (const post of POSTS) {
    const authorId = await idOf(post.by);
    if (await PostModel.exists({ authorId, body: post.body })) {
      continue;
    }
    const created = await createPost(authorId, post.body);
    const at = new Date(Date.now() - post.hoursAgo * 3600 * 1000);
    // `createdAt` est immuable pour Mongoose : la date passée s'écrit par le pilote.
    await PostModel.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(created.id) },
      { $set: { createdAt: at, updatedAt: at } },
    );
    report.posts++;
  }

  const resolve = async (
    target: Target,
  ): Promise<{ type: 'track' | 'post'; id: string } | null> => {
    if ('track' in target) {
      const [owner, title] = target.track;
      const track = await TrackModel.findOne(
        { ownerId: await idOf(owner), title, visibility: 'members' },
        { _id: 1 },
      ).lean();
      return track ? { type: 'track', id: track._id.toString() } : null;
    }
    const [author, start] = target.post;
    const post = await PostModel.findOne(
      // Opérateur écrit par le serveur : marqué sûr pour sanitizeFilter (ADR 0008).
      {
        authorId: await idOf(author),
        body: mongoose.trusted({ $regex: `^${escapeRegex(start)}` }),
      },
      { _id: 1 },
    ).lean();
    return post ? { type: 'post', id: post._id.toString() } : null;
  };

  for (const [who, target] of LIKES) {
    const resolved = await resolve(target);
    const memberId = await idOf(who);
    if (
      resolved &&
      !(await LikeModel.exists({
        memberId,
        targetType: resolved.type,
        targetId: new mongoose.Types.ObjectId(resolved.id),
      }))
    ) {
      await like(memberId, resolved.type, resolved.id);
      report.likes++;
    }
  }

  for (const [who, target, body] of COMMENTS) {
    const resolved = await resolve(target);
    const authorId = await idOf(who);
    if (
      !resolved ||
      (await CommentModel.exists({
        authorId,
        targetType: resolved.type,
        targetId: new mongoose.Types.ObjectId(resolved.id),
        body,
      }))
    ) {
      continue;
    }
    await addComment(authorId, resolved.type, resolved.id, body);
    report.comments++;
  }

  for (const conversation of CONVERSATIONS) {
    const from = await idOf(conversation.from);
    const to = await idOf(conversation.to);
    if (await ConversationModel.exists({ pairKey: pairKeyOf(from, to) })) {
      continue;
    }
    const started = await writeToMember(from, to.toString(), conversation.lines[0]!);
    const conversationId = started.conversation.id;
    if (conversation.status === 'ignored') {
      await ignoreConversation(to, conversationId);
    } else if (conversation.status === 'accepted') {
      await acceptConversation(to, conversationId);
      for (const [index, line] of conversation.lines.slice(1).entries()) {
        await sendMessage(index % 2 === 0 ? to : from, conversationId, line);
      }
    }
    report.conversations++;
  }

  return report;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
