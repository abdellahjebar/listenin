/*
 * Portage Angular du composant Volume Control d'audiocn (https://github.com/audiocn/ui).
 * Copyright (c) 2026 OrcDev. Licence MIT (voir l'avis complet dans waveform.ts).
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideVolume1, lucideVolume2, lucideVolumeX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSliderImports } from '@spartan-ng/helm/slider';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';

/** Courbe « perceptuelle » : la position suit l'oreille, le volume est son carré. */
const toPosition = (volume: number) => Math.sqrt(volume);
const toVolume = (position: number) => position ** 2;

/** Bouton muet et curseur de volume. */
@Component({
  selector: 'app-volume-control',
  imports: [NgIcon, HlmButtonImports, HlmSliderImports, HlmTooltipImports],
  providers: [provideIcons({ lucideVolume1, lucideVolume2, lucideVolumeX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-label': 'Volume', class: 'flex items-center gap-2' },
  template: `
    <button
      hlmBtn
      variant="ghost"
      size="icon-sm"
      type="button"
      [attr.aria-label]="muted() ? 'Rétablir le son' : 'Couper le son'"
      [hlmTooltip]="muted() ? 'Rétablir le son' : 'Couper le son'"
      [attr.aria-pressed]="muted()"
      (click)="mutedChange.emit(!muted())"
    >
      <ng-icon [name]="icon()" aria-hidden="true" />
    </button>
    <hlm-slider
      class="w-28"
      aria-label="Volume"
      [step]="5"
      [value]="[position()]"
      (valueChange)="onSlide($event)"
    />
    <span class="text-muted-foreground w-10 text-xs tabular-nums" aria-hidden="true">
      {{ muted() ? '0' : position() }} %
    </span>
  `,
})
export class VolumeControl {
  readonly volume = input.required<number>();
  readonly muted = input(false);
  readonly volumeChange = output<number>();
  readonly mutedChange = output<boolean>();

  protected readonly position = computed(() => Math.round(toPosition(this.volume()) * 100));
  protected readonly icon = computed(() => {
    if (this.muted() || this.volume() === 0) {
      return 'lucideVolumeX';
    }
    return this.volume() < 0.34 ? 'lucideVolume1' : 'lucideVolume2';
  });

  protected onSlide(value: number[] | number): void {
    const position = Array.isArray(value) ? (value[0] ?? 0) : value;
    this.volumeChange.emit(toVolume(position / 100));
  }
}
