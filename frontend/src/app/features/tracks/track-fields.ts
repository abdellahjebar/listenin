import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  FormField,
  maxLength,
  required,
  validate,
  type FieldTree,
  type SchemaPath,
} from '@angular/forms/signals';
import { HlmComboboxImports } from '@spartan-ng/helm/combobox';
import { HlmFieldImports } from '@spartan-ng/helm/field';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { INSTRUMENT_LABELS, INSTRUMENT_OPTIONS } from '../../core/catalog/catalog';

export const TITLE_MAX = 120;
export const CREDITS_MAX = 500;
export const CAPTION_MAX = 280;

/** Ce que le musicien dit d'une piste, au dépôt comme à la modification. */
export interface TrackDetails {
  title: string;
  role: string | null;
  credits: string;
  /** Ce que le musicien dit en partageant la piste ; facultative. */
  caption: string;
}

/** Les règles du contrat pour ces champs (TrackUpload, TrackUpdate). */
export function trackDetailsRules(path: {
  title: SchemaPath<string>;
  role: SchemaPath<string | null>;
  credits: SchemaPath<string>;
  caption: SchemaPath<string>;
}): void {
  required(path.title, { message: 'Obligatoire' });
  validate(path.title, ({ value }) =>
    value() !== '' && value().trim() === '' ? { kind: 'blank', message: 'Obligatoire' } : null,
  );
  maxLength(path.title, TITLE_MAX, { message: `${TITLE_MAX} caractères max.` });
  validate(path.role, ({ value }) =>
    value() ? null : { kind: 'required', message: 'Obligatoire' },
  );
  maxLength(path.credits, CREDITS_MAX, { message: `${CREDITS_MAX} caractères max.` });
  maxLength(path.caption, CAPTION_MAX, { message: `${CAPTION_MAX} caractères max.` });
}

/**
 * Titre, rôle joué (liste fermée, avec recherche), légende et crédits ; erreurs sur la ligne du
 * libellé.
 */
@Component({
  selector: 'app-track-fields',
  imports: [FormField, HlmComboboxImports, HlmFieldImports, HlmInputImports, HlmTextareaImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <hlm-field>
      <div class="flex items-baseline justify-between gap-2">
        <label hlmFieldLabel [for]="idPrefix() + '-title'">Titre</label>
        @if (title()().errors()[0]; as error) {
          <hlm-field-error [validator]="error.kind" class="text-xs">{{
            error.message
          }}</hlm-field-error>
        }
      </div>
      <input hlmInput autocomplete="off" [id]="idPrefix() + '-title'" [formField]="title()" />
    </hlm-field>

    <hlm-field>
      <div class="flex items-baseline justify-between gap-2">
        <label hlmFieldLabel [for]="idPrefix() + '-role'">Rôle joué</label>
        @if (role()().errors()[0]; as error) {
          <hlm-field-error [validator]="error.kind" class="text-xs">{{
            error.message
          }}</hlm-field-error>
        }
      </div>
      <hlm-combobox
        autoHighlight
        [formField]="role()"
        [itemToString]="roleLabel"
        [filterOptions]="{ sensitivity: 'base' }"
      >
        <hlm-combobox-input
          placeholder="Guitare, chant, production…"
          triggerAriaLabel="Afficher la liste des rôles"
          [inputId]="idPrefix() + '-role'"
        />
        <hlm-combobox-content *hlmComboboxPortal>
          <hlm-combobox-empty>Aucun résultat.</hlm-combobox-empty>
          <div hlmComboboxList>
            @for (option of roles; track option.code) {
              <hlm-combobox-item [value]="option.code">{{ option.label }}</hlm-combobox-item>
            }
          </div>
        </hlm-combobox-content>
      </hlm-combobox>
    </hlm-field>

    <hlm-field>
      <div class="flex items-baseline justify-between gap-2">
        <label hlmFieldLabel [for]="idPrefix() + '-caption'">
          Légende <span class="text-muted-foreground font-normal">(facultatif)</span>
        </label>
        @if (caption()().errors()[0]; as error) {
          <hlm-field-error [validator]="error.kind" class="text-xs">{{
            error.message
          }}</hlm-field-error>
        } @else {
          <span hlmFieldDescription class="text-xs tabular-nums" aria-live="polite">
            {{ caption()().value().length }}/{{ captionMax }}
          </span>
        }
      </div>
      <textarea
        hlmTextarea
        rows="2"
        class="resize-none"
        placeholder="Enregistré en live hier soir, je cherche un batteur…"
        [id]="idPrefix() + '-caption'"
        [formField]="caption()"
      ></textarea>
    </hlm-field>

    <hlm-field>
      <div class="flex items-baseline justify-between gap-2">
        <label hlmFieldLabel [for]="idPrefix() + '-credits'">Crédits</label>
        @if (credits()().errors()[0]; as error) {
          <hlm-field-error [validator]="error.kind" class="text-xs">{{
            error.message
          }}</hlm-field-error>
        } @else {
          <span hlmFieldDescription class="text-xs tabular-nums" aria-live="polite">
            {{ credits()().value().length }}/{{ creditsMax }}
          </span>
        }
      </div>
      <textarea
        hlmTextarea
        rows="2"
        class="resize-none"
        placeholder="Basse : Nina ; batterie : Max…"
        [id]="idPrefix() + '-credits'"
        [formField]="credits()"
      ></textarea>
    </hlm-field>
  `,
})
export class TrackFields {
  readonly title = input.required<FieldTree<string>>();
  readonly role = input.required<FieldTree<string | null>>();
  readonly credits = input.required<FieldTree<string>>();
  readonly caption = input.required<FieldTree<string>>();
  /** Préfixe des identifiants : « track » donne #track-title, #track-role, #track-credits. */
  readonly idPrefix = input('track');

  protected readonly roles = INSTRUMENT_OPTIONS;
  protected readonly creditsMax = CREDITS_MAX;
  protected readonly captionMax = CAPTION_MAX;
  protected readonly roleLabel = (code: string): string =>
    INSTRUMENT_LABELS[code as keyof typeof INSTRUMENT_LABELS] ?? code;
}
