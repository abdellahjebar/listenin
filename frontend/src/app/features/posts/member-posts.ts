import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
} from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { type Post, PostsApi } from '../../core/api/posts-api';
import { PostCard } from './post-card';

type Status = 'loading' | 'ready' | 'error';

/** Les publications d'un membre, sur son profil et sur « Mon profil » (story 17). */
@Component({
  selector: 'app-member-posts',
  imports: [HlmButtonImports, HlmSkeletonImports, PostCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @switch (status()) {
      @case ('loading') {
        <hlm-skeleton class="h-24 w-full rounded-xl" aria-label="Chargement des publications" />
      }
      @case ('error') {
        <p role="alert" class="text-destructive text-sm">
          Les publications n'ont pas pu être chargées.
        </p>
      }
      @default {
        @if (posts().length === 0) {
          <p class="text-muted-foreground text-sm">{{ emptyText() }}</p>
        } @else {
          @for (post of posts(); track post.id) {
            <app-post-card
              [post]="post"
              [musician]="{ memberId: memberId(), name: name(), photoVersion: photoVersion() }"
              [class.ring-2]="post.id === highlightId()"
              [class.ring-highlight]="post.id === highlightId()"
              [attr.data-post-id]="post.id"
              (deleted)="drop($event)"
            />
          }
          @if (nextCursor()) {
            <button
              hlmBtn
              variant="outline"
              size="sm"
              type="button"
              class="self-start"
              [disabled]="loadingMore()"
              (click)="loadMore()"
            >
              {{ loadingMore() ? 'Chargement…' : 'Plus de publications' }}
            </button>
          }
        }
      }
    }
  `,
})
export class MemberPosts {
  private readonly api = inject(PostsApi);

  readonly memberId = input.required<string>();
  readonly name = input.required<string>();
  /** La photo du membre (ADR 0020), sur chacune de ses publications. */
  readonly photoVersion = input<string | null>(null);
  readonly emptyText = input('Aucune publication pour l’instant.');
  /** La publication venue d'une notification (ADR 0019), entourée et amenée à l'écran. */
  readonly highlightId = input<string | null>(null);

  protected readonly posts = signal<Post[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly status = signal<Status>('loading');
  protected readonly loadingMore = signal(false);
  private requested = '';
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => {
      const memberId = this.memberId();
      untracked(() => void this.load(memberId));
    });
  }

  private async load(memberId: string): Promise<void> {
    this.requested = memberId;
    this.status.set('loading');
    try {
      const page = await this.api.listByMember(memberId);
      if (this.requested === memberId) {
        this.posts.set(page.items);
        this.nextCursor.set(page.nextCursor);
        this.status.set('ready');
        this.revealHighlight();
      }
    } catch {
      if (this.requested === memberId) {
        this.status.set('error');
      }
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) {
      return;
    }
    this.loadingMore.set(true);
    try {
      const page = await this.api.listByMember(this.memberId(), cursor);
      this.posts.update((posts) => [...posts, ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } finally {
      this.loadingMore.set(false);
    }
  }

  private revealHighlight(): void {
    const id = this.highlightId();
    if (id) {
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector(`[data-post-id="${CSS.escape(id)}"]`)
            ?.scrollIntoView?.({ block: 'center' }),
        { injector: this.injector },
      );
    }
  }

  protected drop(postId: string): void {
    this.posts.update((posts) => posts.filter((post) => post.id !== postId));
  }
}
