import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMusic } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { toApiFailure } from '../../core/api/api-failure';
import { ProfilesApi } from '../../core/api/profiles-api';
import type { Post } from '../../core/api/posts-api';
import { type DiscoverItem, TracksApi } from '../../core/api/tracks-api';
import { SessionStore } from '../../core/session/session-store';
import { PostCard } from '../posts/post-card';
import { PostComposer } from '../posts/post-composer';
import { TrackPost } from './track-post';

type Status = 'loading' | 'ready' | 'error' | 'more' | 'more-error';

/**
 * « Découvrir » (stories 10 et 17) : les pistes partagées et les publications des membres, les
 * plus récentes d'abord (fil mixte, ADR 0016). Fil accessible (modèle feed du W3C) ; la suite se charge
 * par un bouton, jamais par défilement infini, pour que le clavier atteigne le bas de la page.
 */
@Component({
  selector: 'app-discover-page',
  imports: [
    NgIcon,
    RouterLink,
    HlmButtonImports,
    HlmEmptyImports,
    HlmSkeletonImports,
    HlmSpinnerImports,
    PostCard,
    PostComposer,
    TrackPost,
  ],
  providers: [provideIcons({ lucideMusic })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 id="discover-title" class="mb-6 text-2xl font-display font-bold">Découvrir</h1>

    @if (profileIncomplete()) {
      <section
        aria-label="Profil à compléter"
        class="mb-6 flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <p>Complétez votre profil pour que les musiciens vous trouvent.</p>
        <a hlmBtn routerLink="/bienvenue">Compléter</a>
      </section>
    }

    <app-post-composer class="mb-6" (published)="onPublished($event)" />

    @switch (status()) {
      @case ('loading') {
        <div class="flex flex-col gap-4" aria-hidden="true">
          @for (n of [1, 2, 3]; track n) {
            <hlm-skeleton class="h-40 w-full rounded-xl" />
          }
        </div>
        <p class="sr-only" role="status">Chargement du fil…</p>
      }
      @case ('error') {
        <div role="alert" class="flex flex-col items-start gap-3">
          <p class="text-destructive">Le fil n'a pas pu être chargé.</p>
          <button hlmBtn variant="outline" type="button" (click)="reload()">Réessayer</button>
        </div>
      }
      @default {
        @if (items().length === 0) {
          <hlm-empty class="border">
            <hlm-empty-header>
              <hlm-empty-media variant="icon">
                <ng-icon name="lucideMusic" aria-hidden="true" />
              </hlm-empty-media>
              <h2 hlmEmptyTitle>Rien dans le fil pour l'instant</h2>
              <p hlmEmptyDescription>
                Les morceaux et les publications des membres apparaîtront ici. Lancez-vous !
              </p>
            </hlm-empty-header>
          </hlm-empty>
        } @else {
          <div
            role="feed"
            class="flex flex-col gap-4"
            aria-labelledby="discover-title"
            [attr.aria-busy]="status() === 'more'"
          >
            @for (item of items(); track keyOf(item); let i = $index) {
              @if (item.kind === 'track') {
                <app-track-post [item]="item" [position]="i + 1" />
              } @else {
                <app-post-card
                  [post]="item.post"
                  [musician]="item.musician"
                  [position]="i + 1"
                  (deleted)="drop($event)"
                />
              }
            }
          </div>

          <div class="mt-6 flex flex-col items-center gap-2">
            @if (status() === 'more-error') {
              <p role="alert" class="text-destructive text-sm">La suite n'a pas pu être chargée.</p>
            }
            @if (nextCursor()) {
              <button
                hlmBtn
                variant="outline"
                type="button"
                [disabled]="status() === 'more'"
                (click)="loadMore()"
              >
                @if (status() === 'more') {
                  <hlm-spinner aria-hidden="true" />
                  Chargement…
                } @else {
                  {{ status() === 'more-error' ? 'Réessayer' : 'Charger la suite' }}
                }
              </button>
            } @else {
              <p class="text-muted-foreground text-sm">Vous avez tout vu pour l'instant.</p>
            }
          </div>
        }
      }
    }
  `,
})
export default class DiscoverPage {
  private readonly tracks = inject(TracksApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** Rappel affiché tant que le profil n'a aucun instrument, ou s'il manque. */
  protected readonly profileIncomplete = signal(false);
  private readonly session = inject(SessionStore);
  /** Le fil mixte : pistes et publications (ADR 0016). */
  protected readonly items = signal<DiscoverItem[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly status = signal<Status>('loading');

  constructor() {
    inject(ProfilesApi)
      .getMine()
      .then(
        (profile) => this.profileIncomplete.set(profile.instruments.length === 0),
        (error: unknown) => this.profileIncomplete.set(toApiFailure(error).status === 404),
      );
    void this.reload();
  }

  protected async reload(): Promise<void> {
    this.status.set('loading');
    try {
      const page = await this.tracks.discover();
      this.items.set(page.items);
      this.nextCursor.set(page.nextCursor);
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  /** La suite du fil ; le focus va au premier morceau ajouté, pour continuer au clavier. */
  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor) {
      return;
    }
    this.status.set('more');
    const firstNew = this.items().length;
    try {
      const page = await this.tracks.discover(cursor);
      this.items.update((items) => [...items, ...page.items]);
      this.nextCursor.set(page.nextCursor);
      this.status.set('ready');
      afterNextRender(
        () => this.host.querySelectorAll<HTMLElement>('[role="article"]')[firstNew]?.focus(),
        { injector: this.injector },
      );
    } catch {
      this.status.set('more-error');
    }
  }

  protected keyOf(item: DiscoverItem): string {
    return item.kind === 'track' ? `track-${item.track.id}` : `post-${item.post.id}`;
  }

  /** Ma nouvelle publication, en tête du fil. */
  protected onPublished(post: Post): void {
    const member = this.session.currentMember();
    const item: DiscoverItem = {
      kind: 'post',
      post,
      musician: {
        memberId: post.memberId,
        name: member?.name ?? '',
        photoVersion: member?.photoVersion ?? null,
        city: '',
        instruments: [],
        genres: [],
      },
    };
    this.items.update((items) => [item, ...items]);
    if (this.status() !== 'ready') {
      this.status.set('ready');
    }
  }

  protected drop(postId: string): void {
    this.items.update((items) =>
      items.filter((item) => item.kind !== 'post' || item.post.id !== postId),
    );
  }
}
