import { signal } from '@angular/core';
import type { AppNotification } from '../../core/api/notifications-api';

export const ADA = { memberId: 'a'.repeat(24), name: 'Ada Lovelace', photoVersion: null };

export const NOTIFICATION = (n: number, extra: Partial<AppNotification> = {}): AppNotification => ({
  id: String(n).padStart(24, 'e'),
  type: 'like',
  target: { type: 'track', id: 't'.repeat(24) },
  targetTitle: 'Nuit sur la Baie',
  actors: [ADA],
  actorCount: 1,
  excerpt: '',
  updatedAt: '2026-11-30T10:00:00.000Z',
  seen: false,
  read: false,
  ...extra,
});

/** Le compteur des non vues, sans flux ni API. */
export class FakeNotificationStore {
  readonly unseen = signal(2);
  readonly version = signal(0);
  markSeenCalls = 0;

  async markSeen(): Promise<void> {
    this.markSeenCalls++;
    this.unseen.set(0);
  }
}
