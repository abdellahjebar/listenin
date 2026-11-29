import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideLoaderCircle, lucidePause, lucidePlay } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import type { Track } from '../../core/api/tracks-api';
import { formatTime } from './format-time';
import { Playback } from './playback';
import { Waveform } from './waveform';

/**
 * Lecteur compact d'une seule piste (fil « Découvrir ») : lecture, onde, temps. Il passe par le
 * service de lecture partagé : lancer cette piste arrête celle qui jouait ailleurs.
 */
@Component({
  selector: 'app-track-player',
  imports: [NgIcon, HlmButtonImports, Waveform],
  providers: [provideIcons({ lucideLoaderCircle, lucidePause, lucidePlay })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center gap-3' },
  template: `
    <button
      hlmBtn
      size="icon"
      type="button"
      class="shrink-0 rounded-full"
      [attr.aria-label]="(playing() ? 'Mettre en pause ' : 'Lire ') + track().title"
      (click)="toggle()"
    >
      @if (loading()) {
        <ng-icon name="lucideLoaderCircle" class="animate-spin" aria-hidden="true" />
      } @else {
        <ng-icon [name]="playing() ? 'lucidePause' : 'lucidePlay'" aria-hidden="true" />
      }
    </button>
    <app-waveform
      class="h-10! min-w-0 flex-1"
      [peaks]="track().peaks"
      [duration]="track().durationSeconds"
      [currentTime]="position()"
      [label]="'Position dans ' + track().title"
      (seek)="seek($event)"
    />
    <span class="text-muted-foreground w-20 shrink-0 text-right text-xs tabular-nums">
      {{ time() }}
    </span>
    @if (failed()) {
      <span role="alert" class="sr-only">Lecture impossible</span>
    }
  `,
})
export class TrackPlayer {
  private readonly playback = inject(Playback);
  readonly track = input.required<Track>();

  private readonly active = computed(() => this.playback.track()?.id === this.track().id);
  protected readonly playing = computed(
    () => this.active() && this.playback.status() === 'playing',
  );
  protected readonly loading = computed(
    () => this.active() && this.playback.status() === 'loading',
  );
  protected readonly failed = computed(() => this.active() && this.playback.status() === 'error');
  protected readonly position = computed(() => (this.active() ? this.playback.currentTime() : 0));
  protected readonly time = computed(() =>
    this.active()
      ? `${formatTime(this.position())} / ${formatTime(this.track().durationSeconds)}`
      : formatTime(this.track().durationSeconds),
  );

  protected toggle(): void {
    void this.playback.toggle(this.track());
  }

  protected seek(seconds: number): void {
    if (this.active()) {
      this.playback.seek(seconds);
    } else {
      void this.playback.play(this.track()).then(() => this.playback.seek(seconds));
    }
  }
}
