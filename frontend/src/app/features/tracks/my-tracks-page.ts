import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMusic, lucideUpload } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { type Track, TracksApi } from '../../core/api/tracks-api';
import { SessionStore } from '../../core/session/session-store';
import { MusicPlayer } from '../../shared/audio/music-player';
import { TrackUploadForm } from './track-upload-form';

type State = { kind: 'loading' } | { kind: 'loaded'; tracks: Track[] } | { kind: 'error' };

/**
 * « Mes pistes » (story 7, première partie) : mes pistes, privées comprises, dans le lecteur, et
 * le dépôt d'une piste (story 6). Modifier, supprimer et ouvrir aux membres : #81.
 */
@Component({
  selector: 'app-my-tracks-page',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmDialogImports,
    HlmEmptyImports,
    HlmSkeletonImports,
    MusicPlayer,
    TrackUploadForm,
  ],
  providers: [provideIcons({ lucideMusic, lucideUpload })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-6">
      <div class="flex items-center justify-between gap-4">
        <h1 class="text-2xl font-bold">Mes pistes</h1>
        @if (state().kind === 'loaded' && myTracks().length > 0) {
          <button hlmBtn type="button" (click)="openUpload()">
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
            <app-music-player [tracks]="myTracks()" [artist]="myName()" />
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
                <button hlmBtn type="button" (click)="openUpload()">
                  <ng-icon name="lucideUpload" aria-hidden="true" />
                  Déposer une piste
                </button>
              </hlm-empty-content>
            </hlm-empty>
          }
        }
      }
    </div>

    <hlm-dialog #uploader>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-xl">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Déposer une piste</h2>
          <p hlmDialogDescription>Elle sera privée : vous seul pourrez l'écouter.</p>
        </hlm-dialog-header>
        <app-track-upload-form (uploaded)="onUploaded($event)" (cancelled)="uploader.close()" />
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export default class MyTracksPage {
  private readonly tracks = inject(TracksApi);
  private readonly session = inject(SessionStore);
  private readonly uploader = viewChild.required<HlmDialog>('uploader');

  protected readonly state = signal<State>({ kind: 'loading' });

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

  protected openUpload(): void {
    this.uploader().open();
  }

  protected onUploaded(track: Track): void {
    // La plus récente d'abord, comme la liste du serveur.
    this.state.set({ kind: 'loaded', tracks: [track, ...this.myTracks()] });
    this.uploader().close();
    toast('Piste déposée', { description: 'Elle est privée : vous seul pouvez l’écouter.' });
  }
}
