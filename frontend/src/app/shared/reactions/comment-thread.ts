import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { toApiFailure } from '../../core/api/api-failure';
import {
  InteractionsApi,
  type TargetType,
  type TrackComment,
} from '../../core/api/interactions-api';
import { exactDate, timeAgo } from '../relative-time';
import { MemberAvatar } from '../member-avatar';

export const COMMENT_MAX = 1000;

type Status = 'loading' | 'ready' | 'error';

/**
 * Les commentaires d'une piste ou d'une publication (stories 15 et 17, ADR 0014, 0016) : écrire, lire du plus récent au plus ancien
 * (« Charger plus », par curseur), supprimer avec confirmation quand on en a le droit. Partagé
 * par la publication (fil déplié) et la ligne du lecteur (boîte de dialogue). Idées de mise en
 * page : commentaires repliables de « Reviews Social Feed » (shadcn.io) et Social Card (Kokonut
 * UI) ; aucun code repris.
 */
@Component({
  selector: 'app-comment-thread',
  imports: [
    MemberAvatar,
    NgIcon,
    RouterLink,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmSkeletonImports,
    HlmSpinnerImports,
    HlmTextareaImports,
  ],
  providers: [provideIcons({ lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <form class="flex flex-col gap-2" (submit)="$event.preventDefault(); publish()">
      <div class="flex items-baseline justify-between gap-2">
        <label class="text-sm font-medium" [for]="inputId()">Ajouter un commentaire</label>
        <span class="text-muted-foreground text-xs tabular-nums" [id]="counterId()">
          {{ draft().length }}/{{ max }}
        </span>
      </div>
      <textarea
        #input
        hlmTextarea
        rows="2"
        class="resize-none"
        placeholder="Un mot pour le musicien…"
        [id]="inputId()"
        [attr.aria-describedby]="counterId()"
        [attr.aria-invalid]="tooLong() || null"
        [value]="draft()"
        (input)="draft.set($any($event.target).value)"
        (keydown.control.enter)="publish()"
        (keydown.meta.enter)="publish()"
      ></textarea>
      @if (sendError(); as message) {
        <p role="alert" class="text-destructive text-sm">{{ message }}</p>
      }
      <div class="flex justify-end">
        <button hlmBtn size="sm" type="submit" [disabled]="!canSend()">
          @if (sending()) {
            <hlm-spinner aria-hidden="true" />
            Publication…
          } @else {
            Publier
          }
        </button>
      </div>
    </form>

    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>

    @switch (status()) {
      @case ('loading') {
        <div class="flex flex-col gap-2" aria-hidden="true">
          <hlm-skeleton class="h-12 w-full" />
          <hlm-skeleton class="h-12 w-full" />
        </div>
        <p class="sr-only" role="status">Chargement des commentaires…</p>
      }
      @case ('error') {
        <div role="alert" class="flex items-center gap-3 text-sm">
          <p class="text-destructive">Les commentaires n'ont pas pu être chargés.</p>
          <button hlmBtn variant="outline" size="sm" type="button" (click)="reload()">
            Réessayer
          </button>
        </div>
      }
      @default {
        @if (comments().length === 0) {
          <p class="text-muted-foreground text-sm">Aucun commentaire pour l'instant.</p>
        } @else {
          <ul
            class="flex flex-col gap-3"
            [attr.aria-label]="'Commentaires sur « ' + targetLabel() + ' »'"
          >
            @for (comment of comments(); track comment.id) {
              <li class="flex gap-2">
                <app-member-avatar
                  size="sm"
                  class="mt-0.5"
                  aria-hidden="true"
                  fallbackClass="text-[0.6rem]"
                  [memberId]="comment.author.memberId"
                  [name]="comment.author.name || 'Membre ListenIn'"
                  [photoVersion]="comment.author.photoVersion"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p class="text-sm">
                    <a
                      class="font-medium hover:underline"
                      [routerLink]="['/musiciens', comment.author.memberId]"
                      >{{ nameOf(comment) }}</a
                    >
                    <span class="text-muted-foreground">
                      ·
                      <time [attr.datetime]="comment.createdAt" [attr.title]="exact(comment)">{{
                        ago(comment)
                      }}</time>
                    </span>
                  </p>
                  <p class="text-sm break-words whitespace-pre-line">{{ comment.body }}</p>
                </div>
                @if (comment.canDelete) {
                  <button
                    hlmBtn
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    class="text-muted-foreground shrink-0"
                    [attr.aria-label]="'Supprimer le commentaire de ' + nameOf(comment)"
                    (click)="askDelete(comment)"
                  >
                    <ng-icon name="lucideTrash2" aria-hidden="true" />
                  </button>
                }
              </li>
            }
          </ul>
        }
        @if (moreError()) {
          <p role="alert" class="text-destructive text-sm">La suite n'a pas pu être chargée.</p>
        }
        @if (nextCursor()) {
          <button
            hlmBtn
            variant="ghost"
            size="sm"
            type="button"
            class="self-start"
            [disabled]="loadingMore()"
            (click)="loadMore()"
          >
            {{ loadingMore() ? 'Chargement…' : 'Voir plus de commentaires' }}
          </button>
        }
      }
    }

    <hlm-alert-dialog #confirmDelete>
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx">
        <hlm-alert-dialog-header>
          <h2 hlmAlertDialogTitle>Supprimer ce commentaire ?</h2>
          <p hlmAlertDialogDescription>Il disparaîtra pour tout le monde. C'est définitif.</p>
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
export class CommentThread implements OnInit {
  private readonly api = inject(InteractionsApi);
  private readonly input = viewChild.required<ElementRef<HTMLTextAreaElement>>('input');
  private readonly confirmDelete = viewChild.required<HlmAlertDialog>('confirmDelete');

  readonly targetType = input<TargetType>('track');
  readonly targetId = input.required<string>();
  /** Pour nommer la liste : « Commentaires sur « … » ». */
  readonly targetLabel = input.required<string>();
  /** +1 à chaque publication, -1 à chaque suppression : le compteur du bouton suit. */
  readonly countChange = output<1 | -1>();

  protected readonly max = COMMENT_MAX;
  protected readonly comments = signal<TrackComment[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly status = signal<Status>('loading');
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal(false);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly announcement = signal('');
  private deleting: TrackComment | null = null;

  protected readonly inputId = computed(() => `comment-input-${this.targetId()}`);
  protected readonly counterId = computed(() => `comment-counter-${this.targetId()}`);
  protected readonly tooLong = computed(() => this.draft().length > COMMENT_MAX);
  protected readonly canSend = computed(
    () => !this.sending() && this.draft().trim().length > 0 && !this.tooLong(),
  );

  ngOnInit(): void {
    void this.reload();
  }

  /** Met le curseur dans le champ, à l'ouverture du fil. */
  focusInput(): void {
    this.input().nativeElement.focus();
  }

  protected async reload(): Promise<void> {
    this.status.set('loading');
    try {
      const page = await this.api.comments(this.targetType(), this.targetId());
      this.comments.set(page.items);
      this.nextCursor.set(page.nextCursor);
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) {
      return;
    }
    this.loadingMore.set(true);
    this.moreError.set(false);
    try {
      const page = await this.api.comments(this.targetType(), this.targetId(), cursor);
      this.comments.update((comments) => [...comments, ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch {
      this.moreError.set(true);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected async publish(): Promise<void> {
    if (!this.canSend()) {
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    try {
      const comment = await this.api.addComment(
        this.targetType(),
        this.targetId(),
        this.draft().trim(),
      );
      this.comments.update((comments) => [comment, ...comments]);
      this.draft.set('');
      this.countChange.emit(1);
      this.announcement.set('Commentaire publié.');
    } catch (error) {
      this.sendError.set(
        toApiFailure(error).status === 429
          ? 'Trop de commentaires en peu de temps : réessayez plus tard.'
          : "Votre commentaire n'a pas pu être publié.",
      );
    } finally {
      this.sending.set(false);
    }
  }

  protected askDelete(comment: TrackComment): void {
    this.deleting = comment;
    this.confirmDelete().open();
  }

  protected async confirmDeletion(): Promise<void> {
    const comment = this.deleting;
    this.confirmDelete().close();
    if (!comment) {
      return;
    }
    try {
      await this.api.removeComment(this.targetType(), this.targetId(), comment.id);
      this.comments.update((comments) => comments.filter((item) => item.id !== comment.id));
      this.countChange.emit(-1);
      toast('Commentaire supprimé');
      this.focusInput();
    } catch {
      toast("Le commentaire n'a pas pu être supprimé", {
        description: 'Réessayez dans un instant.',
      });
    }
  }

  protected nameOf(comment: TrackComment): string {
    return comment.author.name || 'Membre ListenIn';
  }
  protected ago(comment: TrackComment): string {
    return timeAgo(comment.createdAt);
  }
  protected exact(comment: TrackComment): string {
    return exactDate(comment.createdAt);
  }
}
