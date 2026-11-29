import { HttpEventType } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  validate,
  type FieldTree,
  type ValidationError,
} from '@angular/forms/signals';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCircleAlert, lucideMusic, lucideUpload, lucideX } from '@ng-icons/lucide';
import { HlmAttachmentImports } from '@spartan-ng/helm/attachment';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmProgressImports } from '@spartan-ng/helm/progress';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import type { Subscription } from 'rxjs';
import { toApiFailure } from '../../core/api/api-failure';
import { type Track, TracksApi } from '../../core/api/tracks-api';
import {
  analyzeAudio,
  type AudioAnalysis,
  checkFile,
  FILE_ACCEPT,
  MAX_AUDIO_SECONDS,
} from '../../shared/audio/analyze';
import { formatTime } from '../../shared/audio/format-time';
import { Waveform } from '../../shared/audio/waveform';
import { FileDrop } from '../../shared/ui/file-drop';
import { type TrackDetails, TrackFields, trackDetailsRules } from './track-fields';

type FileState = 'idle' | 'processing' | 'uploading' | 'error' | 'done';

interface UploadModel extends TrackDetails {
  attestation: boolean;
}

/** Messages des refus du serveur qui portent sur le fichier (ADR 0012). */
const FILE_ERRORS: Record<string, string> = {
  UnsupportedAudioFormat: 'Format refusé : MP3 ou AAC (.m4a) seulement',
  AudioTooLong: 'Morceau trop long : 15 minutes au plus',
  AudioTooLarge: 'Fichier trop volumineux : 50 Mo au plus',
};

/** « blues_du-dimanche.m4a » devient « blues du dimanche ». */
const titleFromName = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 120);

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
    : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

/**
 * Dépôt d'une piste (story 6) : choix du fichier, analyse dans le navigateur (durée et pics,
 * ADR 0012), crédits et attestation, envoi avec progression et annulation. Tout le visuel vient
 * de Spartan (Empty, Attachment, Progress, Field…) ; FileDrop ne porte que le glisser-déposer.
 */
@Component({
  selector: 'app-track-upload-form',
  imports: [
    NgIcon,
    FormRoot,
    FormField,
    FileDrop,
    TrackFields,
    Waveform,
    HlmAttachmentImports,
    HlmButtonImports,
    HlmCheckboxImports,
    HlmEmptyImports,
    HlmFieldImports,
    HlmProgressImports,
    HlmSpinnerImports,
  ],
  providers: [provideIcons({ lucideCircleAlert, lucideMusic, lucideUpload, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formRoot]="form" novalidate>
      <hlm-field-group class="gap-4">
        @if (generalError(); as message) {
          <p
            role="alert"
            class="border-destructive/50 text-destructive rounded-lg border px-3 py-2 text-sm"
          >
            {{ message }}
          </p>
        }

        <input
          #picker
          type="file"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          [accept]="accept"
          (change)="onPick($event)"
        />

        @if (file(); as chosen) {
          <div class="flex flex-col gap-2">
            <div
              hlmAttachment
              class="w-full rounded-lg border"
              [state]="fileState()"
              [attr.aria-busy]="fileState() === 'processing' || fileState() === 'uploading'"
            >
              <div hlmAttachmentMedia class="bg-muted rounded-md">
                @switch (fileState()) {
                  @case ('processing') {
                    <hlm-spinner aria-hidden="true" />
                  }
                  @case ('uploading') {
                    <hlm-spinner aria-hidden="true" />
                  }
                  @case ('error') {
                    <ng-icon name="lucideCircleAlert" aria-hidden="true" />
                  }
                  @default {
                    <ng-icon name="lucideMusic" aria-hidden="true" />
                  }
                }
              </div>
              <div hlmAttachmentContent class="min-w-0 flex-1">
                <span hlmAttachmentTitle class="truncate">{{ chosen.name }}</span>
                <span
                  hlmAttachmentDescription
                  id="track-file-status"
                  aria-live="polite"
                  [class.text-destructive]="fileState() === 'error'"
                >
                  {{ fileStatus() }}
                </span>
              </div>
              <div hlmAttachmentActions>
                @if (fileState() === 'uploading') {
                  <button hlmAttachmentAction aria-label="Annuler l'envoi" (click)="cancelUpload()">
                    <ng-icon name="lucideX" aria-hidden="true" />
                  </button>
                } @else {
                  <button
                    hlmAttachmentAction
                    aria-label="Retirer le fichier"
                    (click)="removeFile()"
                  >
                    <ng-icon name="lucideX" aria-hidden="true" />
                  </button>
                }
              </div>
            </div>
            @if (fileState() === 'uploading') {
              <hlm-progress aria-label="Envoi du morceau" [value]="progress()">
                <hlm-progress-indicator />
              </hlm-progress>
            } @else if (analysis(); as result) {
              <!-- Aperçu seulement : la position se choisit dans le lecteur. -->
              <div aria-hidden="true">
                <app-waveform
                  class="h-8!"
                  label="Aperçu de l'onde"
                  [peaks]="result.peaks"
                  [duration]="result.durationSeconds"
                  [disabled]="true"
                />
              </div>
            }
          </div>
        } @else {
          <hlm-empty
            appFileDrop
            class="data-dragging:border-primary data-dragging:bg-muted gap-2 border border-dashed p-5 md:p-5"
            (fileDropped)="selectFile($event)"
          >
            <hlm-empty-header>
              <hlm-empty-media variant="icon">
                <ng-icon name="lucideUpload" aria-hidden="true" />
              </hlm-empty-media>
              <p hlmEmptyTitle class="text-base">Glissez votre morceau ici</p>
              <p hlmEmptyDescription id="track-file-hint">MP3 ou AAC (.m4a) · 50 Mo · 15 minutes</p>
            </hlm-empty-header>
            <hlm-empty-content>
              <button
                #chooseButton
                hlmBtn
                variant="outline"
                size="sm"
                type="button"
                aria-describedby="track-file-hint track-file-error"
                (click)="picker.click()"
              >
                Choisir un fichier
              </button>
            </hlm-empty-content>
          </hlm-empty>
          @if (fileError(); as message) {
            <p id="track-file-error" role="alert" class="text-destructive -mt-2 text-sm">
              {{ message }}
            </p>
          }
        }

        <app-track-fields
          [title]="form.title"
          [role]="form.role"
          [credits]="form.credits"
          [caption]="form.caption"
        />

        <hlm-field orientation="horizontal">
          <hlm-checkbox inputId="track-attestation" [formField]="form.attestation" />
          <label hlmFieldLabel class="font-normal leading-snug" for="track-attestation">
            J'atteste détenir les droits sur ce morceau, ou une autorisation de son auteur.
          </label>
          @if (form.attestation().touched() && form.attestation().errors()[0]; as error) {
            <hlm-field-error class="ml-auto text-xs">{{ error.message }}</hlm-field-error>
          }
        </hlm-field>

        <div class="flex justify-end gap-2">
          <button hlmBtn variant="outline" type="button" (click)="cancel()">Annuler</button>
          <button hlmBtn type="submit" [disabled]="busy()">
            @if (fileState() === 'uploading') {
              <hlm-spinner aria-hidden="true" />
              Envoi… {{ progress() }} %
            } @else {
              Déposer
            }
          </button>
        </div>
      </hlm-field-group>
    </form>
  `,
})
export class TrackUploadForm {
  private readonly tracks = inject(TracksApi);

  readonly uploaded = output<Track>();
  readonly cancelled = output();

  protected readonly accept = FILE_ACCEPT;

  protected readonly file = signal<File | null>(null);
  protected readonly fileState = signal<FileState>('idle');
  protected readonly fileError = signal<string | null>(null);
  protected readonly analysis = signal<AudioAnalysis | null>(null);
  protected readonly progress = signal(0);
  protected readonly generalError = signal<string | null>(null);

  private readonly chooseButton = viewChild<ElementRef<HTMLButtonElement>>('chooseButton');
  private analysisRun = 0;
  private upload: Subscription | null = null;
  private settleUpload: (() => void) | null = null;

  protected readonly busy = computed(
    () => this.fileState() === 'processing' || this.fileState() === 'uploading',
  );

  protected readonly fileStatus = computed(() => {
    const file = this.file();
    const analysis = this.analysis();
    switch (this.fileState()) {
      case 'processing':
        return 'Analyse du morceau…';
      case 'uploading':
        return `Envoi · ${this.progress()} %`;
      case 'error':
        return this.fileError() ?? 'Fichier refusé';
      case 'done':
        return 'Déposée';
      default: {
        const size = file ? formatSize(file.size) : '';
        return analysis ? `${size} · ${formatTime(analysis.durationSeconds)}` : size;
      }
    }
  });

  protected readonly model = signal<UploadModel>({
    title: '',
    role: null,
    credits: '',
    caption: '',
    attestation: false,
  });

  readonly form = form(
    this.model,
    (path) => {
      trackDetailsRules(path);
      validate(path.attestation, ({ value }) =>
        value() ? null : { kind: 'required', message: 'Obligatoire' },
      );
    },
    {
      submission: {
        action: (field) => this.send(field),
        // Le fichier est le premier élément : s'il manque, c'est lui qu'on signale d'abord.
        onInvalid: (field) => {
          if (!this.file()) {
            this.requireFile();
            return;
          }
          field().errorSummary()[0]?.fieldTree().focusBoundControl();
        },
      },
    },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.upload?.unsubscribe());
  }

  protected onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.selectFile(file);
    }
  }

  async selectFile(file: File): Promise<void> {
    this.generalError.set(null);
    const problem = checkFile(file);
    if (problem) {
      this.fileError.set(problem);
      return;
    }
    const run = ++this.analysisRun;
    this.file.set(file);
    this.fileError.set(null);
    this.analysis.set(null);
    this.fileState.set('processing');
    if (this.model().title.trim() === '') {
      this.model.update((model) => ({ ...model, title: titleFromName(file.name) }));
    }

    const analysis = await analyzeAudio(file);
    if (run !== this.analysisRun) {
      return;
    }
    if (analysis && analysis.durationSeconds > MAX_AUDIO_SECONDS) {
      this.fail('Morceau trop long : 15 minutes au plus');
      return;
    }
    this.analysis.set(analysis);
    this.fileState.set('idle');
  }

  protected removeFile(): void {
    this.analysisRun++;
    this.file.set(null);
    this.analysis.set(null);
    this.fileError.set(null);
    this.fileState.set('idle');
    setTimeout(() => this.chooseButton()?.nativeElement.focus());
  }

  protected cancelUpload(): void {
    this.upload?.unsubscribe();
    this.upload = null;
    this.progress.set(0);
    this.fileState.set('idle');
    this.settleUpload?.();
  }

  protected cancel(): void {
    if (this.fileState() === 'uploading') {
      this.cancelUpload();
    }
    this.cancelled.emit();
  }

  private requireFile(): void {
    this.fileError.set('Choisissez un morceau');
    this.chooseButton()?.nativeElement.focus();
  }

  private fail(message: string): void {
    this.fileError.set(message);
    this.fileState.set('error');
  }

  private send(
    field: FieldTree<UploadModel>,
  ): Promise<ValidationError.WithOptionalFieldTree[] | undefined> {
    this.generalError.set(null);
    const file = this.file();
    if (!file || this.fileState() === 'error') {
      if (!file) {
        this.requireFile();
      }
      return Promise.resolve(undefined);
    }
    const value = field().value();

    return new Promise((resolve) => {
      this.settleUpload = () => resolve(undefined);
      this.progress.set(0);
      this.fileState.set('uploading');
      this.upload = this.tracks
        .upload({
          title: value.title.trim(),
          role: value.role ?? '',
          credits: value.credits.trim(),
          caption: value.caption.trim(),
          peaks: this.analysis()?.peaks ?? null,
          file,
        })
        .subscribe({
          next: (event) => {
            if (event.type === HttpEventType.UploadProgress && event.total) {
              this.progress.set(Math.round((event.loaded / event.total) * 100));
            } else if (event.type === HttpEventType.Response && event.body) {
              this.fileState.set('done');
              this.uploaded.emit(event.body);
              resolve(undefined);
            }
          },
          error: (error: unknown) => resolve(this.refused(error, field)),
        });
    });
  }

  /** Chaque refus du serveur à sa place : sur le fichier, sur un champ, ou en tête. */
  private refused(
    error: unknown,
    field: FieldTree<UploadModel>,
  ): ValidationError.WithOptionalFieldTree[] | undefined {
    const failure = toApiFailure(error);
    const fileMessage = FILE_ERRORS[failure.code];
    if (fileMessage) {
      this.fail(fileMessage);
      return undefined;
    }
    this.fileState.set('idle');
    if (failure.status === 429) {
      this.generalError.set('20 dépôts par jour au plus : réessayez demain.');
      return undefined;
    }
    if (failure.status === 400) {
      const fields: Partial<Record<string, FieldTree<unknown>>> = {
        title: field.title,
        role: field.role,
        credits: field.credits,
        attestation: field.attestation,
        caption: field.caption,
      };
      const errors = failure.details.flatMap((detail) => {
        const target = fields[detail.target];
        return target ? [{ kind: 'server', message: 'Refusé', fieldTree: target }] : [];
      });
      if (failure.details.some((detail) => detail.target === 'file' || detail.target === 'peaks')) {
        this.fail('Fichier refusé par le serveur');
      }
      if (errors.length > 0) {
        return errors;
      }
    }
    this.generalError.set('Le dépôt n’a pas abouti. Réessayez dans un instant.');
    return undefined;
  }
}
