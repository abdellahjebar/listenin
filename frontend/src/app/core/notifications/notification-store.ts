import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { NotificationsApi } from '../api/notifications-api';
import { LiveEvents } from '../live/live-events';
import { SessionStore } from '../session/session-store';

/**
 * Le nombre de notifications non vues, pour le badge de la cloche (story 18, ADR 0019). Lu à la
 * connexion et à chaque (re)connexion du flux ; l'événement `notification` le met à jour.
 */
@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly api = inject(NotificationsApi);
  private readonly unseenSignal = signal(0);
  /** Change à chaque nouvelle notification : les listes ouvertes se relisent. */
  private readonly versionSignal = signal(0);

  readonly unseen = this.unseenSignal.asReadonly();
  readonly version = this.versionSignal.asReadonly();

  constructor() {
    const session = inject(SessionStore);
    const live = inject(LiveEvents);
    effect(() => {
      const signedIn = session.isSignedIn();
      live.connectedAt();
      untracked(() => (signedIn ? void this.refresh() : this.unseenSignal.set(0)));
    });
    live.on('notification', ({ unseen }) => {
      if (unseen > this.unseenSignal()) {
        this.versionSignal.update((v) => v + 1);
      }
      this.unseenSignal.set(unseen);
    });
  }

  async refresh(): Promise<void> {
    try {
      this.unseenSignal.set(await this.api.unseen());
    } catch {
      // Le badge garde sa dernière valeur.
    }
  }

  /** Ouverture du panneau ou de la page : tout devient vu, le badge se vide. */
  async markSeen(): Promise<void> {
    if (this.unseenSignal() === 0) {
      return;
    }
    this.unseenSignal.set(0);
    try {
      await this.api.markSeen();
    } catch {
      void this.refresh();
    }
  }
}
