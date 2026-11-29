import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMessageCircle } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmHoverCardImports } from '@spartan-ng/helm/hover-card';
import type { DiscoverItem } from '../../core/api/tracks-api';
import { INSTRUMENT_LABELS } from '../../core/catalog/catalog';
import { TrackPlayer } from '../../shared/audio/track-player';
import { CommentThread } from '../../shared/reactions/comment-thread';
import { LikeButton } from '../../shared/reactions/like-button';
import { initials } from '../../shared/initials';
import { exactDate, timeAgo } from '../../shared/relative-time';

/**
 * Une piste présentée comme une publication (story 10) : le musicien, sa légende, le morceau à
 * écouter, les crédits. Article du fil accessible (modèle feed du W3C).
 */
@Component({
  selector: 'app-track-post',
  imports: [
    NgIcon,
    RouterLink,
    HlmAvatarImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmHoverCardImports,
    CommentThread,
    LikeButton,
    TrackPlayer,
  ],
  providers: [provideIcons({ lucideMessageCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'article',
    tabindex: '-1',
    class:
      'bg-card flex gap-3 rounded-xl border p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
    '[attr.aria-labelledby]': 'titleId()',
    '[attr.aria-describedby]': 'item().track.caption ? captionId() : null',
    '[attr.aria-posinset]': 'position()',
    '[attr.aria-setsize]': '-1',
  },
  template: `
    <!-- L'avatar mène aussi au profil, mais le nom suffit au clavier : un seul arrêt. -->
    <a class="shrink-0" tabindex="-1" aria-hidden="true" [routerLink]="profileLink()">
      <hlm-avatar>
        <span hlmAvatarFallback>{{ musicianInitials() }}</span>
      </hlm-avatar>
    </a>
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <p class="text-sm">
        <hlm-hover-card>
          <a hlmHoverCardTrigger class="font-medium hover:underline" [routerLink]="profileLink()">{{
            musicianName()
          }}</a>
          <hlm-hover-card-content *hlmHoverCardPortal class="w-72">
            <div class="flex gap-3">
              <hlm-avatar>
                <span hlmAvatarFallback>{{ musicianInitials() }}</span>
              </hlm-avatar>
              <div class="flex min-w-0 flex-col gap-1">
                <p class="font-medium">{{ musicianName() }}</p>
                @if (item().musician.city) {
                  <p class="text-muted-foreground text-xs">{{ item().musician.city }}</p>
                }
                @if (instruments().length > 0) {
                  <div class="flex flex-wrap gap-1">
                    @for (label of instruments(); track label) {
                      <span hlmBadge variant="outline">{{ label }}</span>
                    }
                  </div>
                }
              </div>
            </div>
          </hlm-hover-card-content>
        </hlm-hover-card>
        <span class="text-muted-foreground">
          · {{ role() }} ·
          <time [attr.datetime]="item().track.createdAt" [attr.title]="exact()">{{ ago() }}</time>
        </span>
      </p>
      <h2 class="font-semibold" [id]="titleId()">{{ item().track.title }}</h2>
      @if (item().track.caption) {
        <p class="whitespace-pre-line" [id]="captionId()">{{ item().track.caption }}</p>
      }
      <app-track-player [track]="item().track" />
      @if (item().track.credits) {
        <p class="text-muted-foreground text-xs">Crédits : {{ item().track.credits }}</p>
      }
      <!-- Rangée d'actions de la publication (stories 14 et 15). -->
      <div class="-ms-2.5 flex items-center gap-1">
        <app-like-button [track]="item().track" />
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
            [trackId]="item().track.id"
            [trackTitle]="item().track.title"
            (countChange)="commentCount.set(commentCount() + $event)"
          />
        }
      </div>
    </div>
  `,
})
export class TrackPost {
  readonly item = input.required<DiscoverItem>();
  /** Rang dans le fil, à partir de 1 (aria-posinset). */
  readonly position = input.required<number>();

  protected readonly titleId = computed(() => `post-title-${this.item().track.id}`);
  protected readonly captionId = computed(() => `post-caption-${this.item().track.id}`);
  protected readonly profileLink = computed(() => ['/musiciens', this.item().musician.memberId]);
  protected readonly musicianName = computed(() => this.item().musician.name || 'Membre ListenIn');
  protected readonly musicianInitials = computed(() => initials(this.musicianName()));
  protected readonly role = computed(() => INSTRUMENT_LABELS[this.item().track.role]);
  protected readonly instruments = computed(() =>
    this.item().musician.instruments.map((code) => INSTRUMENT_LABELS[code]),
  );
  protected readonly ago = computed(() => timeAgo(this.item().track.createdAt));
  protected readonly exact = computed(() => exactDate(this.item().track.createdAt));

  private readonly injector = inject(Injector);
  private readonly thread = viewChild(CommentThread);
  /** Fil des commentaires déplié sous la publication (story 15). */
  protected readonly commentsOpen = signal(false);
  protected readonly commentCount = linkedSignal(() => this.item().track.commentCount);
  protected readonly threadId = computed(() => `post-comments-${this.item().track.id}`);
  protected readonly commentsLabel = computed(
    () => `Commentaires « ${this.item().track.title} », ${this.commentCount()}`,
  );

  /** Déplie le fil et met le curseur dans le champ ; replie s'il est ouvert. */
  protected toggleComments(): void {
    this.commentsOpen.update((open) => !open);
    if (this.commentsOpen()) {
      afterNextRender(() => this.thread()?.focusInput(), { injector: this.injector });
    }
  }
}
