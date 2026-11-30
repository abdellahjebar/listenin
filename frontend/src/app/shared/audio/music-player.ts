/*
 * Portage Angular du bloc Music Player d'audiocn (https://github.com/audiocn/ui).
 * Copyright (c) 2026 OrcDev. Licence MIT (voir l'avis complet dans waveform.ts).
 *
 * Écarts à l'original : l'onde vient des pics enregistrés au dépôt (ADR 0012), sans décoder le
 * fichier ; pas de raccourcis lettres (INTERFACE.md) ; pas de baisse du son au micro (ducking).
 */
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  type TemplateRef,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideLoaderCircle,
  lucideMusic,
  lucidePause,
  lucidePlay,
  lucideRepeat,
  lucideRepeat1,
  lucideShuffle,
  lucideSkipBack,
  lucideSkipForward,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmItemImports } from '@spartan-ng/helm/item';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import type { Track } from '../../core/api/tracks-api';
import { INSTRUMENT_LABELS } from '../../core/catalog/catalog';
import { formatRemaining, formatTime } from './format-time';
import { Playback } from './playback';
import { VolumeControl } from './volume-control';
import { Waveform } from './waveform';

export type Repeat = 'off' | 'all' | 'one';

const REPEAT_LABELS: Record<Repeat, string> = {
  off: 'Répétition désactivée',
  all: 'Répéter toute la liste',
  one: 'Répéter ce morceau',
};
const NEXT_REPEAT: Record<Repeat, Repeat> = { off: 'all', all: 'one', one: 'off' };

/** Lecteur et liste de lecture : les pistes d'un musicien, une à la fois. */
@Component({
  selector: 'app-music-player',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    HlmButtonImports,
    HlmItemImports,
    HlmTooltipImports,
    VolumeControl,
    Waveform,
  ],
  providers: [
    provideIcons({
      lucideLoaderCircle,
      lucideMusic,
      lucidePause,
      lucidePlay,
      lucideRepeat,
      lucideRepeat1,
      lucideShuffle,
      lucideSkipBack,
      lucideSkipForward,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (current(); as track) {
      <div class="bg-card flex flex-col gap-4 rounded-xl border p-4">
        <div class="flex items-center gap-3">
          <div
            class="bg-muted text-muted-foreground flex size-12 shrink-0 items-center justify-center rounded-lg"
          >
            <ng-icon name="lucideMusic" size="20" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <p class="truncate font-medium">{{ track.title }}</p>
            <p class="text-muted-foreground truncate text-sm">
              {{ artist() }} · {{ roleLabel(track) }}
            </p>
          </div>
        </div>

        <app-waveform
          [peaks]="track.peaks"
          [duration]="track.durationSeconds"
          [currentTime]="position()"
          [label]="'Position dans ' + track.title"
          (seek)="seekTo($event)"
        />

        <div class="text-muted-foreground flex justify-between text-xs tabular-nums">
          <span>{{ elapsed() }}</span>
          <span>{{ remaining() }}</span>
        </div>

        <div class="flex items-center justify-between">
          <!-- Boutons à bascule simples : la répétition a trois états, que le Toggle de Spartan,
               à deux états, ne suivrait pas. -->
          <button
            hlmBtn
            variant="ghost"
            size="icon"
            type="button"
            class="aria-pressed:bg-muted aria-pressed:text-foreground text-muted-foreground"
            aria-label="Lecture aléatoire"
            hlmTooltip="Lecture aléatoire"
            [attr.aria-pressed]="shuffle()"
            (click)="shuffle.set(!shuffle())"
          >
            <ng-icon name="lucideShuffle" aria-hidden="true" />
          </button>

          <div class="flex items-center gap-2">
            <button
              hlmBtn
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Morceau précédent"
              hlmTooltip="Morceau précédent"
              (click)="previous()"
            >
              <ng-icon name="lucideSkipBack" aria-hidden="true" />
            </button>
            <button
              hlmBtn
              size="icon-lg"
              type="button"
              class="rounded-full"
              [attr.aria-label]="(playing() ? 'Mettre en pause ' : 'Lire ') + track.title"
              (click)="togglePlay()"
            >
              @if (loading()) {
                <ng-icon name="lucideLoaderCircle" class="animate-spin" aria-hidden="true" />
              } @else {
                <ng-icon [name]="playing() ? 'lucidePause' : 'lucidePlay'" aria-hidden="true" />
              }
            </button>
            <button
              hlmBtn
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Morceau suivant"
              hlmTooltip="Morceau suivant"
              [disabled]="!hasNext()"
              (click)="next(true)"
            >
              <ng-icon name="lucideSkipForward" aria-hidden="true" />
            </button>
          </div>

          <button
            hlmBtn
            variant="ghost"
            size="icon"
            type="button"
            class="aria-pressed:bg-muted aria-pressed:text-foreground text-muted-foreground"
            [attr.aria-label]="repeatLabel()"
            [hlmTooltip]="repeatLabel()"
            [attr.aria-pressed]="repeat() !== 'off'"
            (click)="repeat.set(nextRepeat())"
          >
            <ng-icon
              [name]="repeat() === 'one' ? 'lucideRepeat1' : 'lucideRepeat'"
              aria-hidden="true"
            />
          </button>
        </div>

        <app-volume-control
          [volume]="playback.volume()"
          [muted]="playback.muted()"
          (volumeChange)="playback.setVolume($event)"
          (mutedChange)="playback.setMuted($event)"
        />

        @if (failed()) {
          <p role="alert" class="text-destructive text-sm">
            Lecture impossible. Réessayez dans un instant.
          </p>
        }

        <ol hlmItemGroup class="gap-1! rounded-lg border p-1" aria-label="Liste des morceaux">
          @for (item of tracks(); track item.id; let i = $index) {
            <li
              hlmItem
              size="sm"
              class="hover:bg-muted/60 aria-[current=true]:bg-muted has-[button:focus-visible]:ring-ring/50 relative py-1.5 has-[button:focus-visible]:ring-[3px]"
              [attr.aria-current]="i === index() ? 'true' : null"
              [class.ring-2]="item.id === highlighted()"
              [class.ring-highlight]="item.id === highlighted()"
              [attr.data-track-id]="item.id"
            >
              <span hlmItemMedia class="text-muted-foreground w-5 text-sm tabular-nums">
                {{ i + 1 }}
              </span>
              <div hlmItemContent class="min-w-0 gap-0">
                <!-- Toute la ligne lance la lecture ; les actions restent cliquables à part. -->
                <button
                  type="button"
                  class="text-left outline-none after:absolute after:inset-0"
                  (click)="select(i)"
                >
                  <span hlmItemTitle>{{ item.title }}</span>
                </button>
                <span hlmItemDescription class="text-xs">{{ roleLabel(item) }}</span>
              </div>
              <div hlmItemActions class="relative z-10">
                @if (rowActions(); as actions) {
                  <ng-container *ngTemplateOutlet="actions; context: { $implicit: item }" />
                }
                <span class="text-muted-foreground w-10 text-right text-sm tabular-nums">
                  {{ format(item.durationSeconds) }}
                </span>
              </div>
            </li>
          }
        </ol>
      </div>
    }
  `,
})
export class MusicPlayer {
  protected readonly playback = inject(Playback);

  readonly tracks = input.required<Track[]>();
  /** Le musicien, affiché sous le titre. */
  readonly artist = input.required<string>();
  /** Actions propres à chaque ligne (Mes pistes) ; aucune sur le profil d'un musicien. */
  readonly rowActions = input<TemplateRef<{ $implicit: Track }> | null>(null);
  /** La piste à mettre en évidence en arrivant (une notification, ADR 0019) : choisie, sans lecture. */
  readonly initialId = input<string | null>(null);

  /** La piste choisie, par son identifiant : la liste peut changer (suppression) sans décaler. */
  private readonly selectedId = signal<string | null>(null);
  protected readonly index = computed(() =>
    Math.max(
      0,
      this.tracks().findIndex((track) => track.id === this.selectedId()),
    ),
  );
  /** La piste venue d'une notification, entourée jusqu'au prochain choix. */
  protected readonly highlighted = signal<string | null>(null);
  protected readonly shuffle = signal(false);
  protected readonly repeat = signal<Repeat>('off');

  protected readonly current = computed(() => this.tracks()[this.index()] ?? null);
  private readonly isActive = computed(() => {
    const track = this.current();
    return track !== null && this.playback.track()?.id === track.id;
  });
  protected readonly playing = computed(
    () => this.isActive() && this.playback.status() === 'playing',
  );
  protected readonly loading = computed(
    () => this.isActive() && this.playback.status() === 'loading',
  );
  protected readonly failed = computed(() => this.isActive() && this.playback.status() === 'error');
  protected readonly position = computed(() => (this.isActive() ? this.playback.currentTime() : 0));
  protected readonly elapsed = computed(() => formatTime(this.position()));
  protected readonly remaining = computed(() =>
    formatRemaining((this.current()?.durationSeconds ?? 0) - this.position()),
  );
  protected readonly hasNext = computed(
    () => this.shuffle() || this.repeat() === 'all' || this.index() < this.tracks().length - 1,
  );
  protected readonly repeatLabel = computed(() => REPEAT_LABELS[this.repeat()]);
  protected readonly nextRepeat = computed(() => NEXT_REPEAT[this.repeat()]);

  protected readonly format = formatTime;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private appliedInitialId: string | null = null;

  constructor() {
    effect(() => {
      const id = this.initialId();
      const found = id !== null && this.tracks().some((track) => track.id === id);
      if (!found || id === this.appliedInitialId) {
        return;
      }
      untracked(() => {
        this.appliedInitialId = id;
        this.selectedId.set(id);
        this.highlighted.set(id);
        afterNextRender(
          () =>
            this.host.nativeElement
              .querySelector(`[data-track-id="${CSS.escape(id)}"]`)
              ?.scrollIntoView?.({ block: 'center' }),
          { injector: this.injector },
        );
      });
    });
    // Fin d'une de nos pistes : la même (répéter ce morceau), ou la suivante.
    effect(() => {
      if (this.playback.ended() === 0) {
        return;
      }
      untracked(() => {
        if (!this.isActive()) {
          return;
        }
        if (this.repeat() === 'one') {
          void this.playback.play(this.current()!);
        } else if (this.hasNext()) {
          this.next(true);
        }
      });
    });
    // Quitter la page arrête le son : aucun lecteur ne reste pour le contrôler.
    inject(DestroyRef).onDestroy(() => {
      if (this.isActive()) {
        this.playback.pause();
      }
    });
  }

  protected roleLabel(track: Track): string {
    return INSTRUMENT_LABELS[track.role];
  }

  protected togglePlay(): void {
    const track = this.current();
    if (track) {
      void this.playback.toggle(track);
    }
  }

  protected seekTo(seconds: number): void {
    const track = this.current();
    if (!track) {
      return;
    }
    if (!this.isActive()) {
      void this.playback.play(track).then(() => this.playback.seek(seconds));
      return;
    }
    this.playback.seek(seconds);
  }

  protected select(index: number): void {
    this.goTo(index, true);
  }

  /** Au-delà de 3 s, revient au début du morceau ; sinon, le précédent. */
  protected previous(): void {
    if (this.isActive() && this.playback.currentTime() > 3) {
      this.playback.seek(0);
      return;
    }
    const count = this.tracks().length;
    const target = this.index() > 0 ? this.index() - 1 : this.repeat() === 'all' ? count - 1 : 0;
    this.goTo(target, this.playing());
  }

  protected next(play: boolean): void {
    const count = this.tracks().length;
    let target: number;
    if (this.shuffle() && count > 1) {
      do {
        target = Math.floor(Math.random() * count);
      } while (target === this.index());
    } else if (this.index() < count - 1) {
      target = this.index() + 1;
    } else if (this.repeat() === 'all') {
      target = 0;
    } else {
      return;
    }
    this.goTo(target, play);
  }

  private goTo(index: number, play: boolean): void {
    this.highlighted.set(null);
    this.selectedId.set(this.tracks()[index]?.id ?? null);
    if (play) {
      void this.playback.play(this.tracks()[index]!);
    }
  }
}
