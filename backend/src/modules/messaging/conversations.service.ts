import type { components } from '../../api/schema.js';
import { mongoose } from '../../database.js';
import { publish } from '../../events.js';
import { liveEvents } from '../../live/events-hub.js';
import { ApiError } from '../../middleware/errors.js';
import { afterCursor, pageOfFound } from '../../pagination.js';
import { findMusicians, findProfileName } from '../profile/index.js';
import { blockedIdsOf, hasBlocked } from './blocks.service.js';
import { type ConversationDocument, ConversationModel, pairKeyOf } from './conversation.model.js';
import { type MessageDocument, MessageModel } from './message.model.js';

export type ConversationView = components['schemas']['Conversation'];
export type ConversationPage = components['schemas']['ConversationPage'];
export type MessageView = components['schemas']['Message'];
export type MessagePage = components['schemas']['MessagePage'];
export type ConversationStart = components['schemas']['ConversationStart'];
export type UnreadCounts = components['schemas']['UnreadCounts'];
export type Box = 'inbox' | 'requests' | 'ignored';

type MemberId = mongoose.Types.ObjectId;

const DUPLICATE_KEY = 11000;
const notFound = () => new ApiError(404, 'NotFound', 'Ressource inconnue');
const conflict = (message: string) => new ApiError(409, 'Conflict', message);

const otherOf = (conversation: ConversationDocument, me: MemberId): MemberId =>
  conversation.participants.find((id) => !id.equals(me)) ?? me;

/** `readAt` lu tel quel par lean() (objet) ou par un document (Map). */
function readAtOf(conversation: ConversationDocument, me: MemberId): Date | undefined {
  const readAt = conversation.readAt as Map<string, Date> | Record<string, Date>;
  return readAt instanceof Map ? readAt.get(me.toString()) : readAt[me.toString()];
}

function isUnread(conversation: ConversationDocument, me: MemberId): boolean {
  if (conversation.lastMessage.authorId.equals(me)) {
    return false;
  }
  const readAt = readAtOf(conversation, me);
  return !readAt || conversation.lastMessageAt > readAt;
}

/** La conversation telle que ce participant la voit (aucun accusé de lecture de l'autre). */
async function toViews(
  conversations: ConversationDocument[],
  me: MemberId,
): Promise<ConversationView[]> {
  const others = conversations.map((conversation) => otherOf(conversation, me));
  const [musicians, blocked] = await Promise.all([findMusicians(others), blockedIdsOf(me)]);
  const blockedSet = new Set(blocked.map(String));
  return conversations.map((conversation, index) => {
    const other = others[index]!.toString();
    return {
      id: conversation._id.toString(),
      other: {
        memberId: other,
        name: musicians.get(other)?.name ?? '',
        photoVersion: musicians.get(other)?.photoVersion ?? null,
      },
      status: conversation.status,
      initiatedByMe: conversation.initiatorId.equals(me),
      ignoredByMe: conversation.ignoredBy.some((id) => id.equals(me)),
      blockedByMe: blockedSet.has(other),
      lastMessage: {
        body: conversation.lastMessage.body,
        fromMe: conversation.lastMessage.authorId.equals(me),
        createdAt: conversation.lastMessage.createdAt.toISOString(),
      },
      unread: isUnread(conversation, me),
    };
  });
}

async function toView(conversation: ConversationDocument, me: MemberId): Promise<ConversationView> {
  const [view] = await toViews([conversation], me);
  return view!;
}

function messageView(message: MessageDocument, me: MemberId): MessageView {
  return {
    id: message._id.toString(),
    conversationId: message.conversationId.toString(),
    authorId: message.authorId.toString(),
    fromMe: message.authorId.equals(me),
    body: message.body,
    createdAt: message.createdAt.toISOString(),
  };
}

/** Une conversation dont je suis participant ; sinon 404, sans révéler qu'elle existe (A30). */
async function mine(me: MemberId, conversationId: string): Promise<ConversationDocument> {
  const conversation = await ConversationModel.findOne({
    _id: new mongoose.Types.ObjectId(conversationId),
    participants: me,
  }).lean();
  if (!conversation) {
    throw notFound();
  }
  return conversation;
}

/** Le filtre d'une boîte, pour ce membre ; jamais avec un membre qu'il a bloqué. */
async function boxFilter(me: MemberId, box: Box): Promise<Record<string, unknown>> {
  const blocked = await blockedIdsOf(me);
  // Opérateurs écrits par le serveur : marqués sûrs pour sanitizeFilter (ADR 0008).
  const base = [{ participants: me }, { participants: mongoose.trusted({ $nin: blocked }) }];
  const byBox = {
    inbox: { $or: [{ status: 'accepted' }, { status: 'request', initiatorId: me }] },
    requests: {
      status: 'request',
      initiatorId: mongoose.trusted({ $ne: me }),
      ignoredBy: mongoose.trusted({ $ne: me }),
    },
    ignored: { status: 'request', initiatorId: mongoose.trusted({ $ne: me }), ignoredBy: me },
  }[box];
  return { $and: [...base, byBox] };
}

/** Mes conversations d'une boîte, la plus récemment active d'abord, par curseur (ADR 0013). */
export async function listConversations(
  me: MemberId,
  options: { box: Box; before?: string; limit: number },
): Promise<ConversationPage> {
  const filter = await boxFilter(me, options.box);
  const found = await ConversationModel.find({
    ...filter,
    ...afterCursor(options.before, 'lastMessageAt'),
  })
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit, (conversation) => conversation.lastMessageAt);
  return { items: await toViews(page.items, me), nextCursor: page.nextCursor };
}

/** Les compteurs du badge : conversations non lues de la boîte de réception et des demandes. */
export async function countUnread(me: MemberId): Promise<UnreadCounts> {
  const count = async (box: Box) => {
    const conversations = await ConversationModel.find(await boxFilter(me, box), {
      lastMessage: 1,
      lastMessageAt: 1,
      readAt: 1,
    }).lean();
    return conversations.filter((conversation) =>
      isUnread(conversation as ConversationDocument, me),
    ).length;
  };
  const [inbox, requests] = await Promise.all([count('inbox'), count('requests')]);
  return { inbox, requests };
}

export async function getConversation(
  me: MemberId,
  conversationId: string,
): Promise<ConversationView> {
  return toView(await mine(me, conversationId), me);
}

/** Ma conversation avec ce membre, pour le bouton « Écrire » de son profil ; sinon 404. */
export async function findConversationWith(
  me: MemberId,
  memberId: string,
): Promise<ConversationView> {
  const conversation = await ConversationModel.findOne({
    pairKey: pairKeyOf(me, new mongoose.Types.ObjectId(memberId)),
  }).lean();
  if (!conversation) {
    throw notFound();
  }
  return toView(conversation, me);
}

export async function listMessages(
  me: MemberId,
  conversationId: string,
  options: { before?: string; limit: number },
): Promise<MessagePage> {
  const conversation = await mine(me, conversationId);
  const found = await MessageModel.find({
    conversationId: conversation._id,
    ...afterCursor(options.before),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();
  const page = pageOfFound(found, options.limit);
  return {
    items: page.items.map((message) => messageView(message, me)),
    nextCursor: page.nextCursor,
  };
}

/** Prévient les deux participants : chacun reçoit le message vu de son côté (F7). */
function announceMessage(conversation: ConversationDocument, message: MessageDocument): void {
  for (const member of conversation.participants) {
    liveEvents.current.sendTo(member.toString(), 'message', {
      message: messageView(message, member),
    });
  }
}

/**
 * Écrire dans une conversation existante, selon ses règles (ADR 0015) :
 * - un membre qui m'a bloqué : 404, comme un membre introuvable (A33, F8) ;
 * - un membre que j'ai bloqué : 409 ;
 * - une demande : son auteur n'y écrit qu'un message, son destinataire doit d'abord l'accepter
 *   (A29, invariant 12) : 409.
 */
async function writeIn(
  conversation: ConversationDocument,
  me: MemberId,
  body: string,
): Promise<MessageDocument> {
  const other = otherOf(conversation, me);
  if (await hasBlocked(other, me)) {
    throw notFound();
  }
  if (await hasBlocked(me, other)) {
    throw conflict('Vous avez bloqué ce membre');
  }
  if (conversation.status === 'request') {
    throw conflict(
      conversation.initiatorId.equals(me)
        ? 'Attendez une réponse avant d’écrire de nouveau'
        : 'Acceptez la demande pour répondre',
    );
  }
  const message = (
    await MessageModel.create({ conversationId: conversation._id, authorId: me, body: body.trim() })
  ).toObject();
  await ConversationModel.updateOne(
    { _id: conversation._id },
    {
      $set: {
        lastMessage: { body: message.body, authorId: me, createdAt: message.createdAt },
        lastMessageAt: message.createdAt,
        [`readAt.${me.toString()}`]: message.createdAt,
      },
    },
  );
  announceMessage(conversation, message);
  return message;
}

/** Répondre dans une conversation (A30). */
export async function sendMessage(
  me: MemberId,
  conversationId: string,
  body: string,
): Promise<MessageView> {
  const message = await writeIn(await mine(me, conversationId), me, body);
  return messageView(message, me);
}

/**
 * Écrire à un membre (A27) : ouvre une demande, ou écrit dans la conversation existante.
 * Moi-même : 400 (A28) ; membre inconnu ou qui m'a bloqué : 404 (A33) ; membre que j'ai bloqué : 409.
 */
export async function writeToMember(
  me: MemberId,
  memberId: string,
  body: string,
): Promise<ConversationStart> {
  const recipient = new mongoose.Types.ObjectId(memberId);
  if (recipient.equals(me)) {
    throw new ApiError(400, 'ValidationError', 'Impossible de s’écrire à soi-même', [
      { target: 'memberId', message: 'Impossible de s’écrire à soi-même' },
    ]);
  }
  if ((await findProfileName(recipient)) === null || (await hasBlocked(recipient, me))) {
    throw notFound();
  }
  if (await hasBlocked(me, recipient)) {
    throw conflict('Vous avez bloqué ce membre');
  }

  const pairKey = pairKeyOf(me, recipient);
  const existing = await ConversationModel.findOne({ pairKey }).lean();
  if (existing) {
    return startFrom(existing, me, body);
  }

  const now = new Date();
  const text = body.trim();
  let conversation: ConversationDocument;
  try {
    conversation = (
      await ConversationModel.create({
        participants: [me, recipient].sort((a, b) => a.toString().localeCompare(b.toString())),
        pairKey,
        status: 'request',
        initiatorId: me,
        lastMessage: { body: text, authorId: me, createdAt: now },
        lastMessageAt: now,
        readAt: new Map([[me.toString(), now]]),
      })
    ).toObject();
  } catch (error) {
    // Deux premiers messages simultanés : l'autre a créé la conversation, on y écrit.
    if ((error as { code?: number }).code === DUPLICATE_KEY) {
      return startFrom((await ConversationModel.findOne({ pairKey }).lean())!, me, body);
    }
    throw error;
  }
  const message = (
    await MessageModel.create({
      conversationId: conversation._id,
      authorId: me,
      body: text,
      createdAt: now,
    })
  ).toObject();
  liveEvents.current.sendTo(recipient.toString(), 'conversation', {
    conversationId: conversation._id.toString(),
    status: 'request',
  });
  await publish('MessageRequested', {
    conversationId: conversation._id,
    recipientId: recipient,
    actorId: me,
    excerpt: text.slice(0, 140),
  });
  announceMessage(conversation, message);
  return { conversation: await toView(conversation, me), message: messageView(message, me) };
}

async function startFrom(
  conversation: ConversationDocument,
  me: MemberId,
  body: string,
): Promise<ConversationStart> {
  const message = await writeIn(conversation, me, body);
  const updated = (await ConversationModel.findById(conversation._id).lean())!;
  return { conversation: await toView(updated, me), message: messageView(message, me) };
}

/** Une demande dont je suis le destinataire ; son auteur ou un autre membre : 404 (A31). */
async function receivedRequest(
  me: MemberId,
  conversationId: string,
): Promise<ConversationDocument> {
  const conversation = await mine(me, conversationId);
  if (conversation.initiatorId.equals(me)) {
    throw notFound();
  }
  return conversation;
}

/** Accepter une demande (A31) ; sans effet si elle l'est déjà. */
export async function acceptConversation(me: MemberId, conversationId: string): Promise<void> {
  const conversation = await receivedRequest(me, conversationId);
  if (conversation.status === 'accepted') {
    return;
  }
  await ConversationModel.updateOne(
    { _id: conversation._id },
    { $set: { status: 'accepted' }, $pull: { ignoredBy: me } },
  );
  for (const member of conversation.participants) {
    liveEvents.current.sendTo(member.toString(), 'conversation', {
      conversationId: conversation._id.toString(),
      status: 'accepted',
    });
  }
  await publish('RequestResolved', { conversationId: conversation._id, recipientId: me });
  await publish('ConversationAccepted', {
    conversationId: conversation._id,
    recipientId: conversation.initiatorId,
    actorId: me,
  });
}

/** Ignorer une demande (A31) : récupérable, et son auteur n'en sait rien (F8). */
export async function ignoreConversation(me: MemberId, conversationId: string): Promise<void> {
  const conversation = await receivedRequest(me, conversationId);
  if (conversation.status === 'accepted') {
    throw conflict('Cette conversation est déjà acceptée');
  }
  await ConversationModel.updateOne({ _id: conversation._id }, { $addToSet: { ignoredBy: me } });
  await publish('RequestResolved', { conversationId: conversation._id, recipientId: me });
}

/** Marquer comme lue ; l'autre participant n'en voit rien (pas d'accusé de lecture). */
export async function markRead(me: MemberId, conversationId: string): Promise<void> {
  const conversation = await mine(me, conversationId);
  await ConversationModel.updateOne(
    { _id: conversation._id },
    { $set: { [`readAt.${me.toString()}`]: new Date() } },
  );
}
