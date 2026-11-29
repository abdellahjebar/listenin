/*
 * Portage Angular du composant Waveform d'audiocn (https://github.com/audiocn/ui).
 * Copyright (c) 2026 OrcDev. Licence MIT : la permission est accordée, sans frais, à toute
 * personne obtenant une copie de ce logiciel, de l'utiliser, le copier, le modifier et le
 * distribuer, à condition d'inclure cet avis dans toute copie. Le logiciel est fourni « tel
 * quel », sans garantie d'aucune sorte.
 *
 * Écarts à l'original : les pics viennent du dépôt (ADR 0012), jamais d'un décodage du fichier ;
 * sans pics, une simple barre de progression ; libellés en français.
 */
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { speakTime } from './format-time';

const BAR_WIDTH = 3;
const BAR_GAP = 2;
const SMALL_STEP = 5;
const LARGE_STEP = 15;

/** Réduit les pics au nombre de barres : le plus fort de chaque tranche. */
export function resamplePeaks(peaks: readonly number[], bars: number): number[] {
  if (bars <= 0 || peaks.length === 0) {
    return [];
  }
  const result: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const start = Math.floor((bar * peaks.length) / bars);
    const end = Math.max(start + 1, Math.floor(((bar + 1) * peaks.length) / bars));
    let loudest = 0;
    for (let i = start; i < end && i < peaks.length; i++) {
      loudest = Math.max(loudest, peaks[i] ?? 0);
    }
    result.push(loudest);
  }
  return result;
}

/**
 * Forme d'onde cliquable, et curseur de position accessible au clavier (ACC-2) : flèches 5 s,
 * Maj + flèches 15 s, Début et Fin. La position est annoncée en clair.
 */
@Component({
  selector: 'app-waveform',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'slider',
    class:
      'relative block h-14 w-full touch-none rounded-md outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[disabled]:opacity-50 [--waveform:var(--muted-foreground)] [--waveform-progress:var(--primary)]',
    '[attr.tabindex]': 'disabled() ? -1 : 0',
    '[attr.aria-label]': 'label()',
    '[attr.aria-valuemin]': '0',
    '[attr.aria-valuemax]': 'roundedDuration()',
    '[attr.aria-valuenow]': 'roundedTime()',
    '[attr.aria-valuetext]': 'valueText()',
    '[attr.aria-disabled]': 'disabled() ? "true" : null',
    '[attr.data-disabled]': 'disabled() ? "" : null',
    '(keydown)': 'onKeydown($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'dragging = false',
    '(pointercancel)': 'dragging = false',
  },
  template: `<canvas #canvas aria-hidden="true" class="absolute inset-0 size-full"></canvas>`,
})
export class Waveform {
  readonly peaks = input<readonly number[] | null>(null);
  readonly duration = input.required<number>();
  readonly currentTime = input(0);
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly seek = output<number>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly size = signal({ width: 0, height: 0 });
  protected dragging = false;

  protected readonly roundedDuration = computed(() => Math.round(this.duration()));
  protected readonly roundedTime = computed(() =>
    Math.round(Math.min(this.currentTime(), this.duration())),
  );
  protected readonly valueText = computed(
    () => `${speakTime(this.currentTime())} sur ${speakTime(this.duration())}`,
  );

  constructor() {
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(([entry]) => {
        if (entry) {
          this.size.set({ width: entry.contentRect.width, height: entry.contentRect.height });
        }
      });
      observer.observe(this.host);
      inject(DestroyRef).onDestroy(() => observer.disconnect());
    }
    afterRenderEffect(() => this.draw());
  }

  private draw(): void {
    const { width, height } = this.size();
    const peaks = this.peaks();
    const duration = this.duration();
    const progress = duration > 0 ? Math.min(1, this.currentTime() / duration) : 0;
    const canvas = this.canvas().nativeElement;
    const context = width > 0 ? canvas.getContext('2d') : null;
    if (!context) {
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    // Couleurs des jetons du thème, relues à chaque dessin : le thème sombre suit.
    const style = getComputedStyle(this.host);
    const unplayed = style.getPropertyValue('--waveform').trim() || 'gray';
    const played = style.getPropertyValue('--waveform-progress').trim() || 'black';

    const pass = (color: string, clip: number) => {
      context.save();
      context.beginPath();
      context.rect(0, 0, clip, height);
      context.clip();
      context.fillStyle = color;
      if (peaks && peaks.length > 0) {
        const bars = Math.max(1, Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP)));
        resamplePeaks(peaks, bars).forEach((level, index) => {
          const barHeight = Math.max(2, level * height);
          const x = index * (BAR_WIDTH + BAR_GAP);
          context.beginPath();
          context.roundRect(x, (height - barHeight) / 2, BAR_WIDTH, barHeight, BAR_WIDTH / 2);
          context.fill();
        });
      } else {
        // Sans pics (ADR 0012) : une barre de progression simple.
        context.beginPath();
        context.roundRect(0, height / 2 - 2, width, 4, 2);
        context.fill();
      }
      context.restore();
    };
    pass(unplayed, width);
    pass(played, progress * width);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) {
      return;
    }
    const step = event.shiftKey ? LARGE_STEP : SMALL_STEP;
    const now = this.currentTime();
    const targets: Record<string, number> = {
      ArrowLeft: now - step,
      ArrowDown: now - step,
      ArrowRight: now + step,
      ArrowUp: now + step,
      PageDown: now - LARGE_STEP,
      PageUp: now + LARGE_STEP,
      Home: 0,
      End: this.duration(),
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      this.seek.emit(Math.min(Math.max(0, target), this.duration()));
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    if (this.disabled() || event.button !== 0) {
      return;
    }
    this.dragging = true;
    this.host.setPointerCapture?.(event.pointerId);
    this.seekAt(event.clientX);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.dragging) {
      this.seekAt(event.clientX);
    }
  }

  private seekAt(clientX: number): void {
    const box = this.host.getBoundingClientRect();
    if (box.width === 0) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    this.seek.emit(ratio * this.duration());
  }
}
