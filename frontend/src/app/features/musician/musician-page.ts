import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { map } from 'rxjs';
import { toApiFailure } from '../../core/api/api-failure';
import { type Profile, ProfilesApi } from '../../core/api/profiles-api';
import { MemberTracks } from '../../shared/audio/member-tracks';
import { MemberPosts } from '../posts/member-posts';
import { ProfileCard } from '../profile/profile-card';
import { MusicianActions } from './musician-actions';

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; profile: Profile }
  | { kind: 'not-found' }
  | { kind: 'error' };

/** « Profil d'un musicien » (story 5) : lecture seule, réservé aux membres (A6). */
@Component({
  selector: 'app-musician-page',
  imports: [
    NgIcon,
    RouterLink,
    HlmButtonImports,
    HlmEmptyImports,
    HlmSkeletonImports,
    HlmTabsImports,
    MemberPosts,
    MemberTracks,
    MusicianActions,
    ProfileCard,
  ],
  providers: [provideIcons({ lucideUserX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <div class="flex gap-4" aria-busy="true" aria-label="Chargement du profil">
          <hlm-skeleton class="size-20 rounded-full" />
          <div class="flex flex-1 flex-col gap-3">
            <hlm-skeleton class="h-7 w-48" />
            <hlm-skeleton class="h-4 w-24" />
            <hlm-skeleton class="h-6 w-72" />
          </div>
        </div>
      }
      @case ('not-found') {
        <hlm-empty class="border">
          <hlm-empty-header>
            <hlm-empty-media variant="icon">
              <ng-icon name="lucideUserX" aria-hidden="true" />
            </hlm-empty-media>
            <h1 hlmEmptyTitle>Ce musicien est introuvable</h1>
            <p hlmEmptyDescription>Le lien est peut-être erroné, ou le compte n'existe plus.</p>
          </hlm-empty-header>
          <hlm-empty-content>
            <a hlmBtn variant="outline" routerLink="/decouvrir">Retour à Découvrir</a>
          </hlm-empty-content>
        </hlm-empty>
      }
      @case ('error') {
        <div role="alert" class="flex flex-col items-start gap-3">
          <p class="text-destructive">Le profil n'a pas pu être chargé.</p>
          <button hlmBtn variant="outline" type="button" (click)="load(currentId())">
            Réessayer
          </button>
        </div>
      }
      @case ('loaded') {
        @if (loadedProfile(); as profile) {
          <div class="flex flex-col gap-8">
            <app-profile-card [profile]="profile">
              <app-musician-actions
                profileActions
                [memberId]="profile.memberId"
                [name]="profile.name"
              />
            </app-profile-card>
            <hlm-tabs tab="morceaux">
              <hlm-tabs-list [attr.aria-label]="'Ce que partage ' + profile.name">
                <button hlmTabsTrigger="morceaux">Morceaux</button>
                <button hlmTabsTrigger="publications">Publications</button>
              </hlm-tabs-list>
              <!-- Seulement ses pistes « membres » : rien ne révèle les privées (F1). -->
              <div hlmTabsContent="morceaux" class="mt-4">
                <app-member-tracks [memberId]="profile.memberId" [artist]="profile.name" />
              </div>
              <div hlmTabsContent="publications" class="mt-4">
                <app-member-posts
                  [memberId]="profile.memberId"
                  [name]="profile.name"
                  [photoVersion]="profile.photoVersion"
                />
              </div>
            </hlm-tabs>
          </div>
        }
      }
    }
  `,
})
export default class MusicianPage {
  private readonly profiles = inject(ProfilesApi);
  private readonly title = inject(Title);

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly currentId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: '' },
  );

  /** Seul le dernier identifiant demandé compte : passer vite d'un profil à l'autre est sûr. */
  private requested = '';

  constructor() {
    // Même composant d'un musicien à l'autre : on recharge à chaque changement d'identifiant.
    effect(() => void this.load(this.currentId()));
  }

  protected loadedProfile(): Profile | null {
    const state = this.state();
    return state.kind === 'loaded' ? state.profile : null;
  }

  protected async load(id: string): Promise<void> {
    this.requested = id;
    this.state.set({ kind: 'loading' });
    try {
      const profile = await this.profiles.get(id);
      if (this.requested === id) {
        this.state.set({ kind: 'loaded', profile });
        this.title.setTitle(`${profile.name} · ListenIn`);
      }
    } catch (error) {
      if (this.requested === id) {
        const status = toApiFailure(error).status;
        this.state.set(
          status === 404 || status === 400 ? { kind: 'not-found' } : { kind: 'error' },
        );
      }
    }
  }
}
