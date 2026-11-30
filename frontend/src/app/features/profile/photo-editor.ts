import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideImageUp, lucideTrash2, lucideZoomIn, lucideZoomOut } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { ImageCropperComponent, type ImageTransform, type LoadedImage } from 'ngx-image-cropper';
import { toApiFailure } from '../../core/api/api-failure';
import { ProfilesApi } from '../../core/api/profiles-api';
import { MemberAvatar } from '../../shared/member-avatar';

/** Les bornes de l'ADR 0020, vérifiées ici pour un message immédiat ; le serveur revérifie. */
const MAX_BYTES = 8 * 1024 * 1024;
const MIN_SIDE = 128;
/**
 * Formats lus par le navigateur. HEIC (iPhone) est admis ici seulement si le navigateur sait le
 * lire (Safari) : le recadrage l'envoie alors en JPEG, que le serveur accepte.
 */
const READABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

const SERVER_MESSAGES: Record<string, string> = {
  UnsupportedImageFormat: 'Format refusé : JPEG, PNG ou WebP.',
  ImageTooSmall: 'Photo trop petite : 128 × 128 pixels au moins.',
  ImageTooLarge: 'Photo trop grande : 40 mégapixels au plus.',
  PhotoTooLarge: 'Fichier trop lourd : 8 Mo au plus.',
  UnreadableImage: 'Cette photo est illisible ou incomplète.',
};

/**
 * Choisir, recadrer et enregistrer sa photo de profil, ou la retirer (story 19, ADR 0020).
 * Recadrage carré avec aperçu rond (ngx-image-cropper, MIT), chargé avec « Mon profil » seulement,
 * jamais au démarrage. Sans rien toucher, le cadre est centré : on enregistre sans le manipuler.
 * Au clavier, le cadre se déplace avec les flèches ; le zoom a ses deux boutons.
 */
@Component({
  selector: 'app-photo-editor',
  imports: [NgIcon, HlmButtonImports, HlmSpinnerImports, ImageCropperComponent, MemberAvatar],
  providers: [provideIcons({ lucideImageUp, lucideTrash2, lucideZoomIn, lucideZoomOut })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <input
      #picker
      type="file"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      [accept]="accept"
      (change)="pick($event)"
    />

    @if (file(); as file) {
      <!-- Hauteur bornée : les boutons restent visibles, même sur un petit écran. -->
      <div class="bg-muted/60 mx-auto w-full max-w-sm overflow-hidden rounded-lg">
        <image-cropper
          class="mx-auto h-[min(40svh,18rem)]"
          format="jpeg"
          output="blob"
          backgroundColor="#ffffff"
          cropperFrameAriaLabel="Cadre de la photo : déplacez-le avec les flèches du clavier"
          imageAltText="Photo à recadrer"
          [imageFile]="file"
          [aspectRatio]="1"
          [maintainAspectRatio]="true"
          [roundCropper]="true"
          [autoCrop]="false"
          [resizeToWidth]="1024"
          [onlyScaleDown]="true"
          [imageQuality]="92"
          [transform]="transform()"
          (imageLoaded)="loaded($event)"
          (cropperReady)="ready.set(true)"
          (loadImageFailed)="failed()"
        />
      </div>
      <div class="flex items-center justify-center gap-2">
        <button
          hlmBtn
          variant="outline"
          size="icon"
          type="button"
          aria-label="Dézoomer"
          [disabled]="zoom() <= 1"
          (click)="zoomBy(-0.25)"
        >
          <ng-icon name="lucideZoomOut" aria-hidden="true" />
        </button>
        <span
          class="text-muted-foreground w-14 text-center text-sm tabular-nums"
          aria-live="polite"
          >{{ zoomLabel() }}</span
        >
        <button
          hlmBtn
          variant="outline"
          size="icon"
          type="button"
          aria-label="Zoomer"
          [disabled]="zoom() >= 3"
          (click)="zoomBy(0.25)"
        >
          <ng-icon name="lucideZoomIn" aria-hidden="true" />
        </button>
      </div>
      <p class="text-muted-foreground text-center text-xs">
        Déplacez le cercle pour cadrer votre visage, à la souris, au doigt ou avec les flèches.
      </p>
    } @else {
      <div class="flex flex-col items-center gap-3 py-2 text-center">
        <app-member-avatar
          class="size-32"
          fallbackClass="font-display text-4xl font-bold"
          [photoSize]="256"
          [memberId]="memberId()"
          [name]="name()"
          [photoVersion]="photoVersion()"
        />
        <p class="text-muted-foreground text-sm">
          JPEG, PNG ou WebP, 8 Mo au plus. Aucune information cachée de la photo (lieu, appareil,
          date) n'est conservée.
        </p>
      </div>
    }

    @if (error(); as error) {
      <p role="alert" class="text-destructive text-sm">{{ error }}</p>
    }

    @if (confirmingRemoval()) {
      <div
        role="group"
        aria-label="Retirer la photo"
        class="flex flex-col gap-3 rounded-lg border p-3"
      >
        <p class="text-sm">Retirer votre photo ? Vos initiales la remplaceront.</p>
        <div class="flex justify-end gap-2">
          <button
            hlmBtn
            variant="outline"
            size="sm"
            type="button"
            (click)="confirmingRemoval.set(false)"
          >
            Garder
          </button>
          <button
            hlmBtn
            variant="destructive"
            size="sm"
            type="button"
            [disabled]="busy()"
            (click)="remove()"
          >
            Retirer
          </button>
        </div>
      </div>
    }

    <!-- Choisir ou retirer, sous la photo ; Annuler et Enregistrer en pied, à droite. -->
    <div class="flex flex-wrap justify-center gap-2">
      <button hlmBtn variant="outline" type="button" [disabled]="busy()" (click)="picker.click()">
        <ng-icon name="lucideImageUp" aria-hidden="true" />
        {{ file() ? 'Choisir une autre photo' : 'Choisir une photo' }}
      </button>
      @if (photoVersion() && !file() && !confirmingRemoval()) {
        <button
          hlmBtn
          variant="ghost"
          type="button"
          class="text-destructive"
          [disabled]="busy()"
          (click)="confirmingRemoval.set(true)"
        >
          <ng-icon name="lucideTrash2" aria-hidden="true" />
          Retirer la photo
        </button>
      }
    </div>
    <div class="flex justify-end gap-2 border-t pt-4">
      <button hlmBtn variant="outline" type="button" [disabled]="busy()" (click)="cancelled.emit()">
        Annuler
      </button>
      <button hlmBtn type="button" [disabled]="!canSave()" (click)="save()">
        @if (busy()) {
          <hlm-spinner class="size-4" aria-hidden="true" />
        }
        Enregistrer
      </button>
    </div>
  `,
})
export class PhotoEditor {
  private readonly profiles = inject(ProfilesApi);
  private readonly cropper = viewChild(ImageCropperComponent);

  readonly memberId = input.required<string>();
  readonly name = input.required<string>();
  readonly photoVersion = input<string | null>(null);
  /** Photo enregistrée (sa version) ou retirée (null). */
  readonly saved = output<string | null>();
  readonly cancelled = output<void>();

  protected readonly accept = PHOTO_ACCEPT;
  protected readonly file = signal<File | null>(null);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmingRemoval = signal(false);
  protected readonly transform = signal<ImageTransform>({ scale: 1 });
  protected readonly zoom = computed(() => this.transform().scale ?? 1);
  protected readonly zoomLabel = computed(() => `${Math.round(this.zoom() * 100)} %`);
  protected readonly canSave = computed(() => this.file() !== null && this.ready() && !this.busy());

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) {
      return;
    }
    this.error.set(null);
    this.confirmingRemoval.set(false);
    if (file.type && !READABLE.has(file.type)) {
      this.error.set(SERVER_MESSAGES['UnsupportedImageFormat']!);
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error.set(SERVER_MESSAGES['PhotoTooLarge']!);
      return;
    }
    this.ready.set(false);
    this.transform.set({ scale: 1 });
    this.file.set(file);
  }

  protected loaded(image: LoadedImage): void {
    const { width, height } = image.original.size;
    if (Math.min(width, height) < MIN_SIDE) {
      this.error.set(SERVER_MESSAGES['ImageTooSmall']!);
      this.file.set(null);
    }
  }

  protected failed(): void {
    this.file.set(null);
    this.error.set('Ce navigateur ne sait pas lire cette photo : essayez un fichier JPEG ou PNG.');
  }

  protected zoomBy(step: number): void {
    const scale = Math.min(3, Math.max(1, this.zoom() + step));
    this.transform.update((transform) => ({ ...transform, scale }));
  }

  protected async save(): Promise<void> {
    const cropper = this.cropper();
    if (!cropper || !this.canSave()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const cropped = await cropper.crop('blob');
      if (!cropped?.blob) {
        throw new Error('Recadrage impossible');
      }
      this.saved.emit(await this.profiles.setPhoto(cropped.blob, 'photo.jpg'));
    } catch (error) {
      this.error.set(this.messageFor(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.profiles.removePhoto();
      this.saved.emit(null);
    } catch {
      this.error.set('La photo n’a pas pu être retirée. Réessayez dans un instant.');
    } finally {
      this.busy.set(false);
    }
  }

  private messageFor(error: unknown): string {
    const failure = toApiFailure(error);
    if (failure.status === 429) {
      return 'Trop de changements de photo aujourd’hui : réessayez demain.';
    }
    return (
      SERVER_MESSAGES[failure.code] ??
      'La photo n’a pas pu être enregistrée. Réessayez dans un instant.'
    );
  }
}
