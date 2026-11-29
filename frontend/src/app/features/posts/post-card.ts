import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEllipsis, lucideMessageCircle, lucidePencil, lucideTrash2 } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { type Musician, type Post, PostsApi } from '../../core/api/posts-api';
import { SessionStore } from '../../core/session/session-store';
import { initials } from '../../shared/initials';
import { CommentThread } from '../../shared/reactions/comment-thread';
import { LikeButton } from '../../shared/reactions/like-button';
import { exactDate, timeAgo } from '../../shared/relative-time';

export const POST_MAX = 1000;

/**
 * Une publication de texte (story 17, ADR 0016) : l'auteur, la date (« modifiée » si besoin), le
 * texte, puis « J'aime » et les commentaires comme pour une piste. Son auteur la modifie sur
 * place ou la supprime après confirmation. Article du fil accessible (modèle feed du W3C).
 */
@Component({
  selector: 'app-post-card',
  imports: [
    NgIcon,
    RouterLink,
    HlmAlertDialogImports,
    HlmAvatarImports,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmTextareaImports,
    CommentThread,
    LikeButton,
  ],
  providers: [provideIcons({ lucideEllipsis, lucideMessageCircle, lucidePencil, lucideTrash2 })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'article',
    tabindex: '-1',
    class:
      'bg-card flex gap-3 rounded-xl border p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
    '[attr.aria-labelledby]': 'headingId()',
    '[attr.aria-describedby]': 'bodyId()',
    '[attr.aria-posinset]': 'position()',
    '[attr.aria-setsize]': 'position() ? -1 : null',
  },
  template: `
    <a class="shrink-0" tabindex="-1" aria-hidden="true" [routerLink]="profileLink()">
      <hlm-avatar>
        <span hlmAvatarFallback>{{ authorInitials() }}</span>
      </hlm-avatar>
    </a>
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <div class="flex items-start justify-between gap-2">
        <h2 class="text-sm" [id]="headingId()">
          <a class="font-medium hover:underline" [routerLink]="profileLink()">{{ authorName() }}</a>
          <span class="text-muted-foreground font-normal">
            ·
            <time [attr.datetime]="current().createdAt" [attr.title]="exact()">{{ ago() }}</time>
            @if (current().editedAt) {
              · modifiée
            }
          </span>
        </h2>
        @if (isMine() && !editing()) {
          <button
            hlmBtn
            variant="ghost"
            size="icon-sm"
            type="button"
            align="end"
            class="-mt-1 shrink-0"
            [attr.aria-label]="'Actions pour votre publication'"
            [hlmDropdownMenuTrigger]="menu"
          >
            <ng-icon name="lucideEllipsis" aria-hidden="true" />
          </button>
          <ng-template #menu>
            <hlm-dropdown-menu class="min-w-44">
              <button hlmDropdownMenuItem type="button" (click)="startEditing()">
                <ng-icon name="lucidePencil" aria-hidden="true" />
                Modifier
              </button>
              <button
                hlmDropdownMenuItem
                variant="destructive"
                type="button"
                (click)="confirmDelete.open()"
              >
                <ng-icon name="lucideTrash2" aria-hidden="true" />
                Supprimer
              </button>
            </hlm-dropdown-menu>
          </ng-template>
        }
      </div>

      @if (editing()) {
        <form class="flex flex-col gap-2" (submit)="$event.preventDefault(); save()">
          <label class="sr-only" [for]="editId()">Modifier votre publication</label>
          <textarea
            #editor
            hlmTextarea
            rows="3"
            class="resize-none"
            [id]="editId()"
            [attr.aria-invalid]="tooLong() || null"
            [value]="draft()"
            (input)="draft.set($any($event.target).value)"
          ></textarea>
          <div class="flex items-center justify-between gap-2">
            <span
              class="text-muted-foreground text-xs tabular-nums"
              [class.text-destructive]="tooLong()"
            >
              {{ draft().length }}/{{ max }}
            </span>
            <div class="flex gap-2">
              <button hlmBtn variant="outline" size="sm" type="button" (click)="editing.set(false)">
                Annuler
              </button>
              <button hlmBtn size="sm" type="submit" [disabled]="!canSave()">Enregistrer</button>
            </div>
          </div>
        </form>
      } @else {
        <p class="break-words whitespace-pre-line" [id]="bodyId()">{{ current().body }}</p>
      }

      <div class="-ms-2.5 flex items-center gap-1">
        <app-like-button type="post" [target]="likeTarget()" />
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          type="button"
          class="text-muted-foreground tabular-nums"
          [attr.aria-label]="commentsLabel()"
          [attr.aria-expanded]="commentsOpen()"
          [attr.aria-controls]="threadId()"
          (click)="toggleComments()"
        >
          <ng-icon name="lucideMessageCircle" aria-hidden="true" />
          <span aria-hidden="true">{{ commentCount() }}</span>
        </button>
      </div>
      <div [id]="threadId()">
        @if (commentsOpen()) {
          <app-comment-thread
            class="border-t pt-3"
            targetType="post"
            [targetId]="current().id"
            [targetLabel]="label()"
            (countChange)="commentCount.set(commentCount() + $event)"
          />
        }
      </div>
    </div>

    <hlm-alert-dialog #confirmDelete>
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx">
        <hlm-alert-dialog-header>
          <h2 hlmAlertDialogTitle>Supprimer cette publication ?</h2>
          <p hlmAlertDialogDescription>
            Elle disparaîtra pour tout le monde, avec ses likes et ses commentaires. C'est
            définitif.
          </p>
        </hlm-alert-dialog-header>
        <hlm-alert-dialog-footer>
          <button hlmAlertDialogCancel variant="outline">Annuler</button>
          <button hlmAlertDialogAction variant="destructive" (click)="remove()">Supprimer</button>
        </hlm-alert-dialog-footer>
      </hlm-alert-dialog-content>
    </hlm-alert-dialog>
  `,
})
export class PostCard {
  private readonly api = inject(PostsApi);
  private readonly session = inject(SessionStore);
  private readonly injector = inject(Injector);
  private readonly deleteDialog = viewChild.required<HlmAlertDialog>('confirmDelete');
  private readonly thread = viewChild(CommentThread);

  readonly post = input.required<Post>();
  readonly musician = input.required<Pick<Musician, 'memberId' | 'name'>>();
  /** Rang dans le fil, à partir de 1 (aria-posinset) ; absent hors du fil. */
  readonly position = input<number | null>(null);
  /** La publication a été supprimée : la liste qui la contient la retire. */
  readonly deleted = output<string>();

  protected readonly max = POST_MAX;
  /** La publication telle qu'affichée : celle reçue, puis celle enregistrée après modification. */
  protected readonly current = linkedSignal(() => this.post());
  protected readonly editing = signal(false);
  protected readonly draft = signal('');
  protected readonly saving = signal(false);
  protected readonly commentsOpen = signal(false);
  protected readonly commentCount = linkedSignal(() => this.current().commentCount);

  protected readonly isMine = computed(
    () => this.session.currentMember()?.id === this.current().memberId,
  );
  protected readonly authorName = computed(() => this.musician().name || 'Membre ListenIn');
  protected readonly authorInitials = computed(() => initials(this.authorName()));
  protected readonly profileLink = computed(() => ['/musiciens', this.current().memberId]);
  protected readonly label = computed(() => `la publication de ${this.authorName()}`);
  protected readonly likeTarget = computed(() => ({ ...this.current(), title: this.label() }));
  protected readonly headingId = computed(() => `post-heading-${this.current().id}`);
  protected readonly bodyId = computed(() => `post-body-${this.current().id}`);
  protected readonly editId = computed(() => `post-edit-${this.current().id}`);
  protected readonly threadId = computed(() => `post-thread-${this.current().id}`);
  protected readonly commentsLabel = computed(
    () => `Commentaires sur ${this.label()}, ${this.commentCount()}`,
  );
  protected readonly ago = computed(() => timeAgo(this.current().createdAt));
  protected readonly exact = computed(() => exactDate(this.current().createdAt));
  protected readonly tooLong = computed(() => this.draft().length > POST_MAX);
  protected readonly canSave = computed(
    () => !this.saving() && this.draft().trim().length > 0 && !this.tooLong(),
  );

  protected toggleComments(): void {
    this.commentsOpen.update((open) => !open);
    if (this.commentsOpen()) {
      afterNextRender(() => this.thread()?.focusInput(), { injector: this.injector });
    }
  }

  protected startEditing(): void {
    this.draft.set(this.current().body);
    this.editing.set(true);
    afterNextRender(() => document.getElementById(this.editId())?.focus(), {
      injector: this.injector,
    });
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    try {
      this.current.set(await this.api.update(this.current().id, this.draft().trim()));
      this.editing.set(false);
      toast('Publication modifiée');
    } catch {
      toast("La publication n'a pas pu être modifiée", {
        description: 'Réessayez dans un instant.',
      });
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    this.deleteDialog().close();
    try {
      await this.api.remove(this.current().id);
      toast('Publication supprimée');
      this.deleted.emit(this.current().id);
    } catch {
      toast("La publication n'a pas pu être supprimée", {
        description: 'Réessayez dans un instant.',
      });
    }
  }
}
