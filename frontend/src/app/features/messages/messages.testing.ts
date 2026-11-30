import { signal } from '@angular/core';
import type { ChatMessage, Conversation } from '../../core/api/messaging-api';
import type { LiveEventMap, LiveEventName } from '../../core/live/live-events';

export const ME = '0123456789abcdef01234567';
export const ADA = '76543210fedcba9876543210';

export const CONVERSATION = (extra: Partial<Conversation> = {}): Conversation => ({
  id: 'c'.repeat(24).replace(/c/g, 'a'),
  other: { memberId: ADA, name: 'Ada Lovelace', photoVersion: null },
  status: 'accepted',
  initiatedByMe: false,
  ignoredByMe: false,
  blockedByMe: false,
  lastMessage: { body: 'On joue samedi ?', fromMe: false, createdAt: '2026-11-29T10:00:00.000Z' },
  unread: false,
  ...extra,
});

export const MESSAGE = (n: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: String(n).padStart(24, 'b'),
  conversationId: CONVERSATION().id,
  authorId: ADA,
  fromMe: false,
  body: `Message ${n}`,
  createdAt: '2026-11-29T10:00:00.000Z',
  ...extra,
});

/** Un faux flux d'événements : les tests déclenchent les événements à la main. */
export class FakeLiveEvents {
  readonly connectedAt = signal<number | null>(null);
  private readonly handlers = new Map<string, ((data: unknown) => void)[]>();

  on<K extends LiveEventName>(name: K, handler: (data: LiveEventMap[K]) => void): () => void {
    this.handlers.set(name, [
      ...(this.handlers.get(name) ?? []),
      handler as (data: unknown) => void,
    ]);
    return () => undefined;
  }

  emit<K extends LiveEventName>(name: K, data: LiveEventMap[K]): void {
    for (const handler of this.handlers.get(name) ?? []) handler(data);
  }
}
