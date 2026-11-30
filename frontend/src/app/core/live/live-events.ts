import {
  DestroyRef,
  effect,
  inject,
  Injectable,
  InjectionToken,
  signal,
  untracked,
} from '@angular/core';
import type { components } from '../api/schema';
import { SessionStore } from '../session/session-store';

/** Les événements du flux, par nom (contrat : schémas LiveEvent…, ADR 0015). */
export interface LiveEventMap {
  ready: components['schemas']['LiveEventReady'];
  message: components['schemas']['LiveEventMessage'];
  conversation: components['schemas']['LiveEventConversation'];
  notification: components['schemas']['LiveEventNotification'];
}
export type LiveEventName = keyof LiveEventMap;

export type LiveStatus = 'closed' | 'connecting' | 'open';

/** Fabrique d'EventSource, remplacée par un faux dans les tests (jsdom n'en a pas). */
export const EVENT_SOURCE_FACTORY = new InjectionToken<(url: string) => EventSource>(
  'EVENT_SOURCE_FACTORY',
  { providedIn: 'root', factory: () => (url) => new EventSource(url) },
);

export const LIVE_EVENTS_URL = '/api/events';
/** Si le navigateur abandonne (refus, serveur absent), nouvel essai après ce délai. */
export const REOPEN_DELAY_MS = 30_000;

type Handler = (data: unknown) => void;

/** EventSource.CLOSED, écrit en clair : jsdom (tests) ne définit pas EventSource. */
const CLOSED = 2;

/**
 * Le flux d'événements en direct (ADR 0015, #111) : un seul EventSource par onglet, ouvert tant
 * qu'un membre est connecté, fermé à la déconnexion. Le navigateur se reconnecte seul après une
 * coupure ; s'il abandonne (401, 429, serveur absent), un nouvel essai part 30 secondes plus tard.
 * Pas de rejeu des événements manqués : à chaque `ready`, `connectedAt` change, et les écrans
 * qui en dépendent relisent leurs données.
 */
@Injectable({ providedIn: 'root' })
export class LiveEvents {
  private readonly session = inject(SessionStore);
  private readonly create = inject(EVENT_SOURCE_FACTORY);

  private readonly statusSignal = signal<LiveStatus>('closed');
  private readonly connectedAtSignal = signal<number | null>(null);
  /** État du flux, pour un indicateur éventuel. */
  readonly status = this.statusSignal.asReadonly();
  /** Moment du dernier `ready` : change à chaque (re)connexion. */
  readonly connectedAt = this.connectedAtSignal.asReadonly();

  private source: EventSource | null = null;
  private reopenTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly handlers = new Map<string, Set<Handler>>();
  /** Écouteurs posés sur la source actuelle, un par nom d'événement. */
  private readonly attached = new Set<string>();

  constructor() {
    effect(() => {
      const memberId = this.session.currentMember()?.id ?? null;
      untracked(() => (memberId ? this.open() : this.close()));
    });
    inject(DestroyRef).onDestroy(() => this.close());
  }

  /**
   * S'abonne à un type d'événement ; renvoie la fonction de désabonnement. Dans un composant :
   * `inject(DestroyRef).onDestroy(live.on('message', …))`.
   */
  on<K extends LiveEventName>(name: K, handler: (data: LiveEventMap[K]) => void): () => void {
    const set = this.handlers.get(name) ?? new Set<Handler>();
    set.add(handler as Handler);
    this.handlers.set(name, set);
    this.attach(name);
    return () => set.delete(handler as Handler);
  }

  private open(): void {
    if (this.source) {
      return;
    }
    clearTimeout(this.reopenTimer);
    this.statusSignal.set('connecting');
    const source = this.create(LIVE_EVENTS_URL);
    this.source = source;
    this.attached.clear();
    this.attach('ready');
    for (const name of this.handlers.keys()) {
      this.attach(name);
    }
    source.onerror = () => {
      if (source.readyState === CLOSED) {
        // Le navigateur abandonne : nouvel essai plus tard, si le membre est toujours connecté.
        this.drop();
        this.statusSignal.set('closed');
        this.reopenTimer = setTimeout(() => {
          if (this.session.currentMember()) {
            this.open();
          }
        }, REOPEN_DELAY_MS);
      } else {
        this.statusSignal.set('connecting');
      }
    };
  }

  private close(): void {
    clearTimeout(this.reopenTimer);
    this.drop();
    this.statusSignal.set('closed');
    this.connectedAtSignal.set(null);
  }

  private drop(): void {
    this.source?.close();
    this.source = null;
    this.attached.clear();
  }

  private attach(name: string): void {
    const source = this.source;
    if (!source || this.attached.has(name)) {
      return;
    }
    this.attached.add(name);
    source.addEventListener(name, (event) => {
      let data: unknown;
      try {
        data = JSON.parse((event as MessageEvent<string>).data);
      } catch {
        return;
      }
      if (name === 'ready') {
        this.statusSignal.set('open');
        this.connectedAtSignal.set(Date.now());
      }
      for (const handler of this.handlers.get(name) ?? []) {
        handler(data);
      }
    });
  }
}
