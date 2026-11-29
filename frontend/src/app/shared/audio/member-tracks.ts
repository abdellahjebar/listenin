import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  type TemplateRef,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMusic } from '@ng-icons/lucide';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { type Track, TracksApi } from '../../core/api/tracks-api';
import { CommentsDialogButton } from '../reactions/comments-dialog-button';
import { LikeButton } from '../reactions/like-button';
import { MusicPlayer } from './music-player';

type State = { kind: 'loading' } | { kind: 'loaded'; tracks: Track[] } | { kind: 'error' };

/**
 * Les pistes *membres* d'un musicien dans le lecteur (story 5) : ce que voient les autres, sur
 * son profil comme sur « Mon profil » (#90). Jamais ses pistes privées ni leur nombre (F1).
 */
@Component({
  selector: 'app-member-tracks',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    HlmEmptyImports,
    HlmSkeletonImports,
    CommentsDialogButton,
    LikeButton,
    MusicPlayer,
  ],
  providers: [provideIcons({ lucideMusic })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <hlm-skeleton class="h-64 w-full rounded-xl" aria-label="Chargement des morceaux" />
      }
      @case ('error') {
        <p role="alert" class="text-destructive text-sm">Les morceaux n'ont pas pu être chargés.</p>
      }
      @default {
        @if (tracks().length > 0) {
          <app-music-player [tracks]="tracks()" [artist]="artist()" [rowActions]="likeAction" />
        } @else {
          <hlm-empty class="border">
            <hlm-empty-header>
              <hlm-empty-media variant="icon">
                <ng-icon name="lucideMusic" aria-hidden="true" />
              </hlm-empty-media>
              <h3 hlmEmptyTitle>{{ emptyTitle() }}</h3>
              @if (emptyDescription(); as description) {
                <p hlmEmptyDescription>{{ description }}</p>
              }
            </hlm-empty-header>
            @if (emptyAction(); as action) {
              <hlm-empty-content>
                <ng-container *ngTemplateOutlet="action" />
              </hlm-empty-content>
            }
          </hlm-empty>
        }
      }
    }

    <!-- Sur chaque ligne du lecteur : aimer et commenter la piste (stories 14 et 15). -->
    <ng-template #likeAction let-track>
      <app-like-button [target]="track" />
      <app-comments-dialog-button [track]="track" />
    </ng-template>
  `,
})
export class MemberTracks {
  private readonly api = inject(TracksApi);

  readonly memberId = input.required<string>();
  /** Le musicien, affiché sous chaque titre dans le lecteur. */
  readonly artist = input.required<string>();
  readonly emptyTitle = input("Aucun morceau partagé pour l'instant");
  readonly emptyDescription = input<string | null>(null);
  /** Action proposée quand il n'y a aucun morceau (« Gérer mes pistes » sur Mon profil). */
  readonly emptyAction = input<TemplateRef<unknown> | null>(null);
  /** Nombre de morceaux affichés, une fois chargés. */
  readonly loaded = output<number>();

  protected readonly state = signal<State>({ kind: 'loading' });
  /** Seul le dernier musicien demandé compte, si l'on passe vite de l'un à l'autre. */
  private requested = '';

  constructor() {
    effect(() => {
      const memberId = this.memberId();
      untracked(() => void this.load(memberId));
    });
  }

  protected tracks(): Track[] {
    const state = this.state();
    return state.kind === 'loaded' ? state.tracks : [];
  }

  private async load(memberId: string): Promise<void> {
    this.requested = memberId;
    this.state.set({ kind: 'loading' });
    try {
      const page = await this.api.listMemberTracks(memberId);
      if (this.requested === memberId) {
        this.state.set({ kind: 'loaded', tracks: page.items });
        this.loaded.emit(page.items.length);
      }
    } catch {
      if (this.requested === memberId) {
        this.state.set({ kind: 'error' });
      }
    }
  }
}
