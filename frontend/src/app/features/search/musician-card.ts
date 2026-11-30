import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmItemImports } from '@spartan-ng/helm/item';
import type { Musician } from '../../core/api/profiles-api';
import { GENRE_LABELS, INSTRUMENT_LABELS } from '../../core/catalog/catalog';
import { MemberAvatar } from '../../shared/member-avatar';

/** Un musicien trouvé (story 11) : toute la carte mène à son profil. */
@Component({
  selector: 'app-musician-card',
  imports: [MemberAvatar, RouterLink, HlmBadgeImports, HlmItemImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      hlmItem
      variant="outline"
      class="hover:bg-muted/50 has-[a:focus-visible]:ring-ring/50 relative h-full items-start has-[a:focus-visible]:ring-[3px]"
    >
      <div hlmItemMedia>
        <app-member-avatar
          [memberId]="musician().memberId"
          [name]="musician().name"
          [photoVersion]="musician().photoVersion"
        />
      </div>
      <div hlmItemContent class="min-w-0">
        <a
          hlmItemTitle
          class="outline-none after:absolute after:inset-0"
          [routerLink]="['/musiciens', musician().memberId]"
          >{{ musician().name }}</a
        >
        @if (musician().city) {
          <span hlmItemDescription>{{ musician().city }}</span>
        }
        <div class="mt-1 flex flex-wrap gap-1">
          @for (label of instruments(); track label) {
            <span hlmBadge>{{ label }}</span>
          }
          @for (label of genres(); track label) {
            <span hlmBadge variant="outline">{{ label }}</span>
          }
        </div>
      </div>
    </div>
  `,
})
export class MusicianCard {
  readonly musician = input.required<Musician>();

  protected readonly instruments = computed(() =>
    this.musician().instruments.map((code) => INSTRUMENT_LABELS[code]),
  );
  protected readonly genres = computed(() =>
    this.musician().genres.map((code) => GENRE_LABELS[code]),
  );
}
