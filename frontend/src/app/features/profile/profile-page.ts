import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCamera, lucidePencil } from '@ng-icons/lucide';
import { toApiFailure } from '../../core/api/api-failure';
import { type Profile, type ProfileUpdate, ProfilesApi } from '../../core/api/profiles-api';
import { SessionStore } from '../../core/session/session-store';
import { MemberTracks } from '../../shared/audio/member-tracks';
import { MemberPosts } from '../posts/member-posts';
import { ProfileCard } from './profile-card';
import { PhotoEditor } from './photo-editor';
import { ProfileForm } from './profile-form';

type State =
  | { kind: 'loading' }
  | { kind: 'loaded'; profile: Profile }
  | { kind: 'missing' }
  | { kind: 'error' };

/** « Mon profil » (story 3) : la fiche, et sa modification dans une Dialog. */
@Component({
  selector: 'app-profile-page',
  imports: [
    RouterLink,
    HlmButtonImports,
    HlmDialogImports,
    HlmSkeletonImports,
    HlmTabsImports,
    NgIcon,
    MemberPosts,
    MemberTracks,
    PhotoEditor,
    ProfileCard,
    ProfileForm,
  ],
  providers: [provideIcons({ lucideCamera, lucidePencil })],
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
      @case ('error') {
        <p role="alert" class="text-destructive">
          Le profil n'a pas pu être chargé. Réessayez dans un instant.
        </p>
      }
      @default {
        <div class="flex flex-col gap-8">
          @if (loadedProfile(); as profile) {
            <app-profile-card [profile]="profile">
              <button
                avatarAction
                type="button"
                class="bg-background text-foreground hover:bg-accent focus-visible:ring-ring/50 absolute right-0 bottom-0 flex size-9 cursor-pointer items-center justify-center rounded-full border shadow-sm outline-none focus-visible:ring-3 sm:right-1 sm:bottom-1"
                [attr.aria-label]="
                  profile.photoVersion
                    ? 'Changer ma photo de profil'
                    : 'Ajouter une photo de profil'
                "
                (click)="photoDialog.open()"
              >
                <ng-icon name="lucideCamera" aria-hidden="true" />
              </button>
              <button hlmBtn variant="outline" type="button" profileActions (click)="openEditor()">
                <ng-icon name="lucidePencil" aria-hidden="true" />
                Modifier mon profil
              </button>
            </app-profile-card>

            <!-- Ce que voient les autres membres : jamais mes pistes privées (F1). -->
            <hlm-tabs [tab]="highlightPost() ? 'publications' : 'morceaux'">
              <hlm-tabs-list aria-label="Ce que je partage">
                <button hlmTabsTrigger="morceaux">Morceaux</button>
                <button hlmTabsTrigger="publications">Mes publications</button>
              </hlm-tabs-list>
              <div hlmTabsContent="morceaux" class="mt-4 flex flex-col gap-3">
                <div class="flex items-center justify-between gap-4">
                  <p class="text-muted-foreground text-sm">
                    Ce que les autres membres entendent de vous.
                  </p>
                  @if (sharedCount() > 0) {
                    <a hlmBtn variant="outline" size="sm" routerLink="/mes-pistes">
                      Gérer mes pistes
                    </a>
                  }
                </div>
                <app-member-tracks
                  emptyTitle="Aucun morceau ouvert aux membres"
                  emptyDescription="Les autres membres ne voient pas encore vos morceaux."
                  [memberId]="profile.memberId"
                  [artist]="profile.name"
                  [emptyAction]="manageTracks"
                  (loaded)="sharedCount.set($event)"
                />
              </div>
              <div hlmTabsContent="publications" class="mt-4">
                <app-member-posts
                  emptyText="Vous n’avez rien publié. Publiez depuis « Découvrir »."
                  [memberId]="profile.memberId"
                  [name]="profile.name"
                  [photoVersion]="profile.photoVersion"
                  [highlightId]="highlightPost()"
                />
              </div>
            </hlm-tabs>
          } @else {
            <div class="flex flex-col items-start gap-3">
              <h1 class="font-display text-2xl font-bold">Mon profil</h1>
              <p class="text-muted-foreground">
                Votre profil est vide : complétez-le pour que les musiciens vous trouvent.
              </p>
              <button hlmBtn type="button" (click)="openEditor()">Compléter mon profil</button>
            </div>
          }
        </div>
      }
    }

    <ng-template #manageTracks>
      <a hlmBtn routerLink="/mes-pistes">Gérer mes pistes</a>
    </ng-template>

    <!-- Le recadrage (ngx-image-cropper) n'est chargé qu'avec « Mon profil », jamais au démarrage (#103). -->
    <hlm-dialog #photoDialog>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-lg">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Photo de profil</h2>
          <p hlmDialogDescription>Elle remplace vos initiales partout où votre nom apparaît.</p>
        </hlm-dialog-header>
        @if (loadedProfile(); as profile) {
          <app-photo-editor
            [memberId]="profile.memberId"
            [name]="profile.name"
            [photoVersion]="profile.photoVersion"
            (saved)="onPhotoSaved($event)"
            (cancelled)="ctx.close()"
          />
        }
      </hlm-dialog-content>
    </hlm-dialog>

    <hlm-dialog #editor>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-2xl">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Modifier mon profil</h2>
          <p hlmDialogDescription>Ce que les autres membres voient de vous.</p>
        </hlm-dialog-header>
        <app-profile-form
          [initial]="formInitial()"
          (saved)="onSaved($event)"
          (cancelled)="editor.close()"
        />
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export default class ProfilePage {
  private readonly profiles = inject(ProfilesApi);
  private readonly session = inject(SessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly editor = viewChild.required<HlmDialog>('editor');
  private readonly photoDialog = viewChild.required<HlmDialog>('photoDialog');

  protected readonly state = signal<State>({ kind: 'loading' });
  /** Nombre de mes morceaux ouverts aux membres, une fois chargés. */
  protected readonly sharedCount = signal(0);
  protected readonly loadedProfile = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.profile : null;
  });
  protected readonly formInitial = computed<ProfileUpdate>(
    () =>
      this.loadedProfile() ?? {
        name: this.session.currentMember()?.name ?? '',
        instruments: [],
        genres: [],
        city: '',
        bio: '',
        contact: null,
      },
  );

  /** /profil?modifier=1 (menu du compte) ouvre la modification, même si la page est déjà ouverte. */
  private readonly queryParams = toSignal(this.route.queryParamMap);
  /** /profil?publication=… (une notification) : l'onglet Publications, la publication entourée. */
  protected readonly highlightPost = computed(() => this.queryParams()?.get('publication') ?? null);

  constructor() {
    void this.load();
    effect(() => {
      const wantsEditor = this.queryParams()?.has('modifier') ?? false;
      const ready = this.state().kind === 'loaded' || this.state().kind === 'missing';
      if (wantsEditor && ready) {
        untracked(() => {
          this.openEditor();
          void this.router.navigate([], { queryParams: {}, replaceUrl: true });
        });
      }
    });
  }

  private async load(): Promise<void> {
    try {
      this.state.set({ kind: 'loaded', profile: await this.profiles.getMine() });
    } catch (error) {
      this.state.set(toApiFailure(error).status === 404 ? { kind: 'missing' } : { kind: 'error' });
    }
  }

  protected openEditor(): void {
    this.editor().open();
  }

  /** Photo enregistrée ou retirée : la fiche et la barre changent aussitôt. */
  protected onPhotoSaved(photoVersion: string | null): void {
    const profile = this.loadedProfile();
    if (profile) {
      this.state.set({ kind: 'loaded', profile: { ...profile, photoVersion } });
    }
    this.session.photoChanged(photoVersion);
    this.photoDialog().close();
    toast(photoVersion ? 'Photo enregistrée' : 'Photo retirée');
  }

  protected onSaved(profile: Profile): void {
    this.state.set({ kind: 'loaded', profile });
    this.editor().close();
    toast('Profil enregistré');
  }
}
