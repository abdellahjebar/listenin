import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { type Track, trackAudioUrl } from '../../core/api/tracks-api';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

/**
 * La lecture audio de l'application : une seule balise <audio>, donc une seule piste à la fois.
 * Le navigateur demande le son par plages (HTTP Range, PERF-3) ; rien n'est téléchargé avant
 * la première lecture (preload « none »). Inspiré de useAudioPlayer d'audiocn (MIT, OrcDev).
 */
@Injectable({ providedIn: 'root' })
export class Playback {
  private readonly document = inject(DOCUMENT);
  private element: HTMLAudioElement | null = null;
  private frame = 0;

  readonly track = signal<Track | null>(null);
  readonly status = signal<PlaybackStatus>('idle');
  /** Position, mise à jour à chaque image pendant la lecture pour une onde fluide. */
  readonly currentTime = signal(0);
  readonly volume = signal(1);
  readonly muted = signal(false);
  /** Incrémenté à chaque fin de piste : la liste de lecture enchaîne la suivante. */
  readonly ended = signal(0);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.element?.pause();
      cancelAnimationFrame(this.frame);
    });
  }

  private audio(): HTMLAudioElement {
    if (this.element) {
      return this.element;
    }
    const audio = this.document.createElement('audio');
    audio.preload = 'none';
    const on = (event: string, handler: () => void) => audio.addEventListener(event, handler);
    on('playing', () => {
      this.status.set('playing');
      this.tick();
    });
    on('waiting', () => this.status.set('loading'));
    on('pause', () => {
      if (!audio.ended && this.status() !== 'error') {
        this.status.set('paused');
      }
      this.currentTime.set(audio.currentTime);
    });
    on('ended', () => {
      this.status.set('ended');
      this.currentTime.set(this.track()?.durationSeconds ?? audio.currentTime);
      this.ended.update((count) => count + 1);
    });
    on('error', () => this.status.set('error'));
    on('timeupdate', () => this.currentTime.set(audio.currentTime));
    this.element = audio;
    return audio;
  }

  private tick(): void {
    cancelAnimationFrame(this.frame);
    const step = () => {
      const audio = this.element;
      if (!audio || audio.paused) {
        return;
      }
      this.currentTime.set(audio.currentTime);
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  isCurrent(track: Track): boolean {
    return this.track()?.id === track.id;
  }

  /** Lit cette piste ; si c'en est une autre, elle remplace la précédente. */
  async play(track: Track): Promise<void> {
    const audio = this.audio();
    if (!this.isCurrent(track)) {
      audio.src = trackAudioUrl(track.id);
      this.track.set(track);
      this.currentTime.set(0);
    } else if (audio.ended) {
      audio.currentTime = 0;
    }
    this.status.set('loading');
    try {
      await audio.play();
    } catch {
      // Lecture refusée (autoplay) ou interrompue : l'utilisateur relance.
      if (this.status() !== 'error') {
        this.status.set('paused');
      }
    }
  }

  pause(): void {
    this.element?.pause();
  }

  toggle(track: Track): Promise<void> | void {
    const playing = this.status() === 'playing' || this.status() === 'loading';
    return this.isCurrent(track) && playing ? this.pause() : this.play(track);
  }

  seek(seconds: number): void {
    const duration = this.track()?.durationSeconds ?? 0;
    const target = Math.min(Math.max(0, seconds), duration);
    if (this.element) {
      this.element.currentTime = target;
    }
    this.currentTime.set(target);
  }

  setVolume(volume: number): void {
    const value = Math.min(Math.max(0, volume), 1);
    this.volume.set(value);
    this.audio().volume = value;
    if (value > 0 && this.muted()) {
      this.setMuted(false);
    }
  }

  setMuted(muted: boolean): void {
    this.muted.set(muted);
    this.audio().muted = muted;
  }
}
