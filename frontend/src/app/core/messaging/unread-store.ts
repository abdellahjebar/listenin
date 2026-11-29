import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { MessagingApi, type UnreadCounts } from '../api/messaging-api';
import { LiveEvents } from '../live/live-events';
import { SessionStore } from '../session/session-store';

const NONE: UnreadCounts = { inbox: 0, requests: 0 };

/**
 * Les conversations non lues, pour le badge de la navigation et les onglets de « Messages »
 * (story 16). Relues à la connexion, à chaque (re)connexion du flux, à chaque message reçu ou
 * demande, et quand une conversation est lue.
 */
@Injectable({ providedIn: 'root' })
export class UnreadStore {
  private readonly api = inject(MessagingApi);
  private readonly session = inject(SessionStore);
  private readonly countsSignal = signal<UnreadCounts>(NONE);

  readonly counts = this.countsSignal.asReadonly();
  readonly total = computed(() => this.counts().inbox + this.counts().requests);

  constructor() {
    const live = inject(LiveEvents);
    effect(() => {
      // Se relit à la connexion et à chaque (re)connexion du flux (ADR 0015 : pas de rejeu).
      const signedIn = this.session.isSignedIn();
      live.connectedAt();
      untracked(() => (signedIn ? void this.refresh() : this.countsSignal.set(NONE)));
    });
    live.on('message', ({ message }) => {
      if (!message.fromMe) {
        void this.refresh();
      }
    });
    live.on('conversation', () => void this.refresh());
  }

  async refresh(): Promise<void> {
    try {
      this.countsSignal.set(await this.api.unread());
    } catch {
      // Le badge garde sa dernière valeur : rien d'utile à afficher de plus.
    }
  }
}
