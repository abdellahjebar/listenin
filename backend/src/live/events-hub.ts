import type { components } from '../api/schema.js';

/**
 * Les événements du flux, par nom (contrat : schémas LiveEvent…).
 */
export interface LiveEventMap {
  ready: components['schemas']['LiveEventReady'];
  message: components['schemas']['LiveEventMessage'];
  conversation: components['schemas']['LiveEventConversation'];
  notification: components['schemas']['LiveEventNotification'];
}

export type LiveEventName = keyof LiveEventMap;

/** Un flux ouvert : un onglet d'un membre (ADR 0015). */
export interface LiveStream {
  readonly memberId: string;
  readonly sessionId: string;
  send<K extends LiveEventName>(name: K, data: LiveEventMap[K]): void;
  close(): void;
}

/**
 * Le diffuseur : qui écoute, et à qui envoyer. Une interface, pour remplacer l'implémentation en
 * mémoire par les change streams de MongoDB le jour où l'API tournera sur plusieurs instances
 * (ADR 0015, déclencheurs de révision).
 */
export interface LiveEventHub {
  add(stream: LiveStream): void;
  remove(stream: LiveStream): void;
  /** Nombre de flux ouverts par ce membre (5 au plus). */
  count(memberId: string): number;
  /** Envoie l'événement à tous les flux de ce membre, et à eux seuls (F7). */
  sendTo<K extends LiveEventName>(memberId: string, name: K, data: LiveEventMap[K]): void;
  /** Ferme les flux ouverts avec cette session (déconnexion). */
  closeSession(sessionId: string): void;
}

export class InMemoryLiveEventHub implements LiveEventHub {
  private readonly streams = new Map<string, Set<LiveStream>>();

  add(stream: LiveStream): void {
    const set = this.streams.get(stream.memberId) ?? new Set();
    set.add(stream);
    this.streams.set(stream.memberId, set);
  }

  remove(stream: LiveStream): void {
    const set = this.streams.get(stream.memberId);
    set?.delete(stream);
    if (set?.size === 0) {
      this.streams.delete(stream.memberId);
    }
  }

  count(memberId: string): number {
    return this.streams.get(memberId)?.size ?? 0;
  }

  sendTo<K extends LiveEventName>(memberId: string, name: K, data: LiveEventMap[K]): void {
    for (const stream of this.streams.get(memberId) ?? []) {
      stream.send(name, data);
    }
  }

  closeSession(sessionId: string): void {
    for (const set of this.streams.values()) {
      for (const stream of set) {
        if (stream.sessionId === sessionId) {
          stream.close();
        }
      }
    }
  }
}

/** Le diffuseur du processus ; les modules envoient par lui (`liveEvents.current.sendTo`). */
export const liveEvents: { current: LiveEventHub } = { current: new InMemoryLiveEventHub() };
