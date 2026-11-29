import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { toApiFailure } from '../../core/api/api-failure';
import { type Post, PostsApi } from '../../core/api/posts-api';
import { POST_MAX } from './post-card';

/** « Publier » en haut de « Découvrir » (story 17) : un texte de 1 à 1 000 caractères. */
@Component({
  selector: 'app-post-composer',
  imports: [HlmButtonImports, HlmSpinnerImports, HlmTextareaImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <form
      class="bg-card flex flex-col gap-2 rounded-xl border p-4"
      aria-labelledby="composer-title"
      (submit)="$event.preventDefault(); publish()"
    >
      <h2 id="composer-title" class="sr-only">Publier</h2>
      <label class="sr-only" for="post-composer">Votre publication</label>
      <textarea
        id="post-composer"
        hlmTextarea
        rows="2"
        class="resize-none"
        placeholder="Une annonce, un projet, un concert à venir…"
        aria-describedby="post-composer-counter"
        [attr.aria-invalid]="tooLong() || null"
        [value]="draft()"
        (input)="draft.set($any($event.target).value)"
      ></textarea>
      @if (error(); as message) {
        <p role="alert" class="text-destructive text-sm">{{ message }}</p>
      }
      <div class="flex items-center justify-between gap-2">
        <span
          id="post-composer-counter"
          class="text-muted-foreground text-xs tabular-nums"
          [class.text-destructive]="tooLong()"
          >{{ draft().length }}/{{ max }}</span
        >
        <button hlmBtn size="sm" type="submit" [disabled]="!canPublish()">
          @if (publishing()) {
            <hlm-spinner aria-hidden="true" />
          }
          Publier
        </button>
      </div>
    </form>
  `,
})
export class PostComposer {
  private readonly api = inject(PostsApi);

  /** La publication créée, à placer en tête du fil. */
  readonly published = output<Post>();

  protected readonly max = POST_MAX;
  protected readonly draft = signal('');
  protected readonly publishing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly tooLong = computed(() => this.draft().length > POST_MAX);
  protected readonly canPublish = computed(
    () => !this.publishing() && this.draft().trim().length > 0 && !this.tooLong(),
  );

  protected async publish(): Promise<void> {
    if (!this.canPublish()) {
      return;
    }
    this.publishing.set(true);
    this.error.set(null);
    try {
      const post = await this.api.create(this.draft().trim());
      this.draft.set('');
      this.published.emit(post);
      toast('Publication en ligne');
    } catch (error) {
      this.error.set(
        toApiFailure(error).status === 429
          ? 'Vous avez déjà publié 10 fois aujourd’hui : réessayez demain.'
          : "Votre publication n'a pas pu être envoyée.",
      );
    } finally {
      this.publishing.set(false);
    }
  }
}
