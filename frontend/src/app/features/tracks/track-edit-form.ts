import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { form, FormRoot, type FieldTree, type ValidationError } from '@angular/forms/signals';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { toApiFailure } from '../../core/api/api-failure';
import { type Track, TracksApi, type TrackUpdate } from '../../core/api/tracks-api';
import { type TrackDetails, TrackFields, trackDetailsRules } from './track-fields';

/** Modifier le titre, le rôle joué et les crédits d'une de mes pistes (A10). */
@Component({
  selector: 'app-track-edit-form',
  imports: [FormRoot, HlmButtonImports, HlmFieldImports, HlmSpinnerImports, TrackFields],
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
        <app-track-fields
          idPrefix="track-edit"
          [title]="form.title"
          [role]="form.role"
          [credits]="form.credits"
          [caption]="form.caption"
        />
        <div class="flex justify-end gap-2">
          <button hlmBtn variant="outline" type="button" (click)="cancelled.emit()">Annuler</button>
          <button hlmBtn type="submit" [disabled]="form().submitting()">
            @if (form().submitting()) {
              <hlm-spinner aria-hidden="true" />
              Enregistrement…
            } @else {
              Enregistrer
            }
          </button>
        </div>
      </hlm-field-group>
    </form>
  `,
})
export class TrackEditForm {
  private readonly tracks = inject(TracksApi);

  readonly track = input.required<Track>();
  readonly saved = output<Track>();
  readonly cancelled = output();
  /** La piste n'existe plus (supprimée ailleurs) : la page la retire. */
  readonly vanished = output<string>();

  protected readonly generalError = signal<string | null>(null);
  protected readonly model = signal<TrackDetails>({
    title: '',
    role: null,
    credits: '',
    caption: '',
  });

  readonly form = form(this.model, (path) => trackDetailsRules(path), {
    submission: {
      action: (field) => this.save(field),
      onInvalid: (field) => field().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });

  constructor() {
    effect(() => {
      const track = this.track();
      this.generalError.set(null);
      this.model.set({
        title: track.title,
        role: track.role,
        credits: track.credits,
        caption: track.caption,
      });
    });
  }

  private async save(
    field: FieldTree<TrackDetails>,
  ): Promise<ValidationError.WithOptionalFieldTree[] | undefined> {
    this.generalError.set(null);
    const value = field().value();
    const changes = {
      title: value.title.trim(),
      role: value.role,
      credits: value.credits.trim(),
      caption: value.caption.trim(),
    } as TrackUpdate;
    try {
      this.saved.emit(await this.tracks.update(this.track().id, changes));
      return undefined;
    } catch (error) {
      const failure = toApiFailure(error);
      if (failure.status === 404) {
        this.vanished.emit(this.track().id);
        return undefined;
      }
      if (failure.status === 400) {
        const fields: Partial<Record<string, FieldTree<unknown>>> = {
          title: field.title,
          role: field.role,
          credits: field.credits,
          caption: field.caption,
        };
        const errors = failure.details.flatMap((detail) => {
          const target = fields[detail.target];
          return target ? [{ kind: 'server', message: 'Refusé', fieldTree: target }] : [];
        });
        if (errors.length > 0) {
          return errors;
        }
      }
      this.generalError.set('L’enregistrement n’a pas abouti. Réessayez dans un instant.');
      return undefined;
    }
  }
}
