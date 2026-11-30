import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideEllipsis,
  lucideLock,
  lucideMusic,
  lucidePencil,
  lucideTrash2,
  lucideUpload,
  lucideUsers,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmTooltipImports } from '@spartan-ng/helm/tooltip';
import { toApiFailure } from '../../core/api/api-failure';
import { type Track, TracksApi } from '../../core/api/tracks-api';
import { SessionStore } from '../../core/session/session-store';
import { MusicPlayer } from '../../shared/audio/music-player';
import { Playback } from '../../shared/audio/playback';
import { CommentsDialogButton } from '../../shared/reactions/comments-dialog-button';
import { LikeButton } from '../../shared/reactions/like-button';
import { TrackEditForm } from './track-edit-form';
import { TrackUploadForm } from './track-upload-form';

type State = { kind: 'loading' } | { kind: 'loaded'; tracks: Track[] } | { kind: 'error' };

/**
 * « Mes pistes » (stories 6, 7, 8) : mes pistes, privées comprises, dans le lecteur ; les
 * déposer, les modifier, les ouvrir aux membres ou les rendre privées, les supprimer.
 */
@Component({
  selector: 'app-my-tracks-page',
  imports: [
    NgIcon,
    HlmAlertDialogImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmDropdownMenuImports,
    HlmEmptyImports,
    HlmSkeletonImports,
    HlmTooltipImports,
    CommentsDialogButton,
    LikeButton,
    MusicPlayer,
    TrackEditForm,
    TrackUploadForm,
  ],
  providers: [
    provideIcons({
      lucideEllipsis,
      lucideLock,
      lucideMusic,
      lucidePencil,
      lucideTrash2,
      lucideUpload,
      lucideUsers,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-6">
      <div class="flex items-center justify-between gap-4">
        <h1 class="text-2xl font-display font-bold">Mes pistes</h1>
        @if (state().kind === 'loaded' && myTracks().length > 0) {
          <button hlmBtn type="button" (click)="uploader.open()">
            <ng-icon name="lucideUpload" aria-hidden="true" />
            Déposer une piste
          </button>
        }
      </div>

      @switch (state().kind) {
        @case ('loading') {
          <hlm-skeleton class="h-64 w-full rounded-xl" aria-label="Chargement de mes pistes" />
        }
        @case ('error') {
          <div role="alert" class="flex flex-col items-start gap-3">
            <p class="text-destructive">Vos pistes n'ont pas pu être chargées.</p>
            <button hlmBtn variant="outline" type="button" (click)="load()">Réessayer</button>
          </div>
        }
        @default {
          @if (myTracks().length > 0) {
            <app-music-player
              [tracks]="myTracks()"
              [artist]="myName()"
              [rowActions]="trackActions"
              [initialId]="highlightId()"
            />
          } @else {
            <hlm-empty class="border">
              <hlm-empty-header>
                <hlm-empty-media variant="icon">
                  <ng-icon name="lucideMusic" aria-hidden="true" />
                </hlm-empty-media>
                <h2 hlmEmptyTitle>Aucune piste pour l'instant</h2>
                <p hlmEmptyDescription>
                  Déposez un morceau : il restera privé tant que vous ne l'ouvrez pas aux membres.
                </p>
              </hlm-empty-header>
              <hlm-empty-content>
                <button hlmBtn type="button" (click)="uploader.open()">
                  <ng-icon name="lucideUpload" aria-hidden="true" />
                  Déposer une piste
                </button>
              </hlm-empty-content>
            </hlm-empty>
          }
        }
      }
    </div>

    <!-- Sur chaque ligne du lecteur : qui entend la piste, et ce qu'on peut en faire. -->
    <ng-template #trackActions let-track>
      <app-like-button [target]="track" />
      <app-comments-dialog-button [track]="track" />
      @if (track.visibility === 'members') {
        <span hlmBadge>Membres</span>
      } @else {
        <span hlmBadge variant="outline">Privée</span>
      }
      <button
        hlmBtn
        variant="ghost"
        size="icon-sm"
        type="button"
        align="end"
        hlmTooltip="Actions"
        [attr.aria-label]="'Actions pour ' + track.title"
        [hlmDropdownMenuTrigger]="trackMenu"
      >
        <ng-icon name="lucideEllipsis" aria-hidden="true" />
      </button>
      <ng-template #trackMenu>
        <hlm-dropdown-menu class="min-w-52">
          <button hlmDropdownMenuItem type="button" (click)="edit(track)">
            <ng-icon name="lucidePencil" aria-hidden="true" />
            Modifier
          </button>
          @if (track.visibility === 'members') {
            <button hlmDropdownMenuItem type="button" (click)="setVisibility(track, 'private')">
              <ng-icon name="lucideLock" aria-hidden="true" />
              Rendre privée
            </button>
          } @else {
            <button hlmDropdownMenuItem type="button" (click)="setVisibility(track, 'members')">
              <ng-icon name="lucideUsers" aria-hidden="true" />
              Ouvrir aux membres
            </button>
          }
          <hlm-dropdown-menu-separator />
          <button
            hlmDropdownMenuItem
            variant="destructive"
            type="button"
            (click)="askDelete(track)"
          >
            <ng-icon name="lucideTrash2" aria-hidden="true" />
            Supprimer
          </button>
        </hlm-dropdown-menu>
      </ng-template>
    </ng-template>

    <hlm-dialog #uploader>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-xl">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Déposer une piste</h2>
          <p hlmDialogDescription>Elle sera privée : vous seul pourrez l'écouter.</p>
        </hlm-dialog-header>
        <app-track-upload-form (uploaded)="onUploaded($event)" (cancelled)="uploader.close()" />
      </hlm-dialog-content>
    </hlm-dialog>

    <hlm-dialog #editor>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-xl">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Modifier la piste</h2>
          <p hlmDialogDescription>Titre, rôle joué et crédits.</p>
        </hlm-dialog-header>
        @if (editing(); as track) {
          <app-track-edit-form
            [track]="track"
            (saved)="onSaved($event)"
            (vanished)="onVanished($event)"
            (cancelled)="editor.close()"
          />
        }
      </hlm-dialog-content>
    </hlm-dialog>

    <hlm-alert-dialog #confirmDelete>
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx">
        <hlm-alert-dialog-header>
          <hlm-alert-dialog-media class="bg-destructive/10 text-destructive">
            <ng-icon name="lucideTrash2" aria-hidden="true" />
          </hlm-alert-dialog-media>
          <h2 hlmAlertDialogTitle>Supprimer « {{ deleting()?.title }} » ?</h2>
          <p hlmAlertDialogDescription>
            Le morceau et son fichier seront supprimés pour tout le monde. C'est définitif.
          </p>
        </hlm-alert-dialog-header>
        <hlm-alert-dialog-footer>
          <button hlmAlertDialogCancel variant="outline">Annuler</button>
          <button hlmAlertDialogAction variant="destructive" (click)="confirmDeletion()">
            Supprimer
          </button>
        </hlm-alert-dialog-footer>
      </hlm-alert-dialog-content>
    </hlm-alert-dialog>
  `,
})
export default class MyTracksPage {
  private readonly tracks = inject(TracksApi);
  private readonly session = inject(SessionStore);
  private readonly playback = inject(Playback);
  /** /mes-pistes?piste=… (une notification) : la piste mise en évidence. */
  protected readonly highlightId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('piste'))),
    { initialValue: null },
  );
  protected readonly uploader = viewChild.required<HlmDialog>('uploader');
  private readonly editor = viewChild.required<HlmDialog>('editor');
  private readonly confirmDelete = viewChild.required<HlmAlertDialog>('confirmDelete');

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly editing = signal<Track | null>(null);
  protected readonly deleting = signal<Track | null>(null);

  constructor() {
    void this.load();
  }

  protected myTracks(): Track[] {
    const state = this.state();
    return state.kind === 'loaded' ? state.tracks : [];
  }

  protected myName(): string {
    return this.session.currentMember()?.name ?? '';
  }

  protected async load(): Promise<void> {
    this.state.set({ kind: 'loading' });
    try {
      this.state.set({ kind: 'loaded', tracks: (await this.tracks.listMine()).items });
    } catch {
      this.state.set({ kind: 'error' });
    }
  }

  private replace(track: Track): void {
    this.state.set({
      kind: 'loaded',
      tracks: this.myTracks().map((item) => (item.id === track.id ? track : item)),
    });
  }

  private drop(trackId: string): void {
    if (this.playback.track()?.id === trackId) {
      this.playback.pause();
    }
    this.state.set({
      kind: 'loaded',
      tracks: this.myTracks().filter((item) => item.id !== trackId),
    });
  }

  protected onUploaded(track: Track): void {
    // La plus récente d'abord, comme la liste du serveur.
    this.state.set({ kind: 'loaded', tracks: [track, ...this.myTracks()] });
    this.uploader().close();
    toast('Piste déposée', { description: 'Elle est privée : vous seul pouvez l’écouter.' });
  }

  protected edit(track: Track): void {
    this.editing.set(track);
    this.editor().open();
  }

  protected onSaved(track: Track): void {
    this.replace(track);
    this.editor().close();
    toast('Piste modifiée');
  }

  /** La piste a été supprimée ailleurs (autre onglet) : on la retire ici aussi. */
  protected onVanished(trackId: string): void {
    this.drop(trackId);
    this.editor().close();
    toast.error('Cette piste n’existe plus');
  }

  /** Ouverte aux membres, ou rendue privée : aussitôt, partout (A12, invariant 8). */
  protected async setVisibility(track: Track, visibility: Track['visibility']): Promise<void> {
    try {
      this.replace(await this.tracks.update(track.id, { visibility }));
      toast(visibility === 'members' ? 'Ouverte aux membres' : 'Rendue privée', {
        description:
          visibility === 'members'
            ? 'Elle apparaît sur votre profil.'
            : 'Plus personne d’autre ne peut l’écouter.',
      });
    } catch (error) {
      this.failed(error, track.id, 'La visibilité n’a pas pu être changée');
    }
  }

  protected askDelete(track: Track): void {
    this.deleting.set(track);
    this.confirmDelete().open();
  }

  protected async confirmDeletion(): Promise<void> {
    const track = this.deleting();
    this.confirmDelete().close();
    if (!track) {
      return;
    }
    try {
      await this.tracks.remove(track.id);
      this.drop(track.id);
      toast('Piste supprimée');
    } catch (error) {
      this.failed(error, track.id, 'La piste n’a pas pu être supprimée');
    }
  }

  private failed(error: unknown, trackId: string, message: string): void {
    if (toApiFailure(error).status === 404) {
      this.drop(trackId);
      toast.error('Cette piste n’existe plus');
      return;
    }
    toast.error(message, { description: 'Réessayez dans un instant.' });
  }
}
