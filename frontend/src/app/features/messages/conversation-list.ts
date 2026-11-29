import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { type Box, type Conversation, MessagingApi } from '../../core/api/messaging-api';
import { LiveEvents } from '../../core/live/live-events';
import { UnreadStore } from '../../core/messaging/unread-store';
import { initials } from '../../shared/initials';
import { exactDate, timeAgo } from '../../shared/relative-time';

/** Les boîtes, telles qu'écrites dans l'adresse (`?boite=demandes`). */
const BOXES: Record<string, Box> = {
  reception: 'inbox',
  demandes: 'requests',
  ignorees: 'ignored',
};

type Status = 'loading' | 'ready' | 'error';

/**
 * Mes conversations par boîte (story 16) : Réception, Demandes, et les demandes ignorées,
 * récupérables. Une ligne : l'autre membre, la date, un extrait du dernier message, en gras si
 * non lu. Lignes inspirées du bloc sidebar-09 de shadcn/ui (MIT), sans reprise de code.
 */
@Component({
  selector: 'app-conversation-list',
  imports: [RouterLink, HlmAvatarImports, HlmBadgeImports, HlmButtonImports, HlmSkeletonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col' },
  template: `
    <nav aria-label="Boîtes" class="flex gap-1 px-4 pt-3 pb-2">
      <a
        hlmBtn
        size="sm"
        routerLink="/messages"
        [queryParams]="{}"
        [variant]="box() === 'inbox' ? 'secondary' : 'ghost'"
        [attr.aria-current]="box() === 'inbox' ? 'page' : null"
      >
        Réception
        @if (unread.counts().inbox > 0) {
          <span hlmBadge class="tabular-nums">{{ unread.counts().inbox }}</span>
        }
      </a>
      <a
        hlmBtn
        size="sm"
        routerLink="/messages"
        [queryParams]="{ boite: 'demandes' }"
        [variant]="box() === 'inbox' ? 'ghost' : 'secondary'"
        [attr.aria-current]="box() === 'requests' ? 'page' : null"
      >
        Demandes
        @if (unread.counts().requests > 0) {
          <span hlmBadge class="tabular-nums">{{ unread.counts().requests }}</span>
        }
      </a>
    </nav>

    <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      @if (box() === 'ignored') {
        <p class="text-muted-foreground px-2 pb-2 text-sm">
          Demandes ignorées : leurs auteurs n'en savent rien. Ouvrez-en une pour l'accepter.
        </p>
      }
      @switch (status()) {
        @case ('loading') {
          <div class="flex flex-col gap-2 px-2" aria-hidden="true">
            @for (n of [1, 2, 3]; track n) {
              <hlm-skeleton class="h-14 w-full" />
            }
          </div>
          <p class="sr-only" role="status">Chargement des conversations…</p>
        }
        @case ('error') {
          <div role="alert" class="flex flex-col items-start gap-2 px-2 text-sm">
            <p class="text-destructive">Les conversations n'ont pas pu être chargées.</p>
            <button hlmBtn variant="outline" size="sm" type="button" (click)="reload()">
              Réessayer
            </button>
          </div>
        }
        @default {
          @if (items().length === 0) {
            <p class="text-muted-foreground px-2 py-6 text-center text-sm">{{ emptyText() }}</p>
          } @else {
            <ul class="flex flex-col gap-0.5">
              @for (conversation of items(); track conversation.id) {
                <li>
                  <a
                    class="hover:bg-muted focus-visible:ring-ring/50 flex gap-3 rounded-lg px-2 py-2 outline-none focus-visible:ring-3"
                    [class.bg-muted]="conversation.id === selectedId()"
                    [routerLink]="['/messages', conversation.id]"
                    [queryParams]="boxParams()"
                    [attr.aria-current]="conversation.id === selectedId() ? 'page' : null"
                  >
                    <hlm-avatar aria-hidden="true">
                      <span hlmAvatarFallback>{{ initialsOf(conversation) }}</span>
                    </hlm-avatar>
                    <span class="flex min-w-0 flex-1 flex-col">
                      <span class="flex items-baseline justify-between gap-2">
                        <span class="truncate text-sm" [class.font-semibold]="conversation.unread">
                          {{ nameOf(conversation) }}
                        </span>
                        <time
                          class="text-muted-foreground shrink-0 text-xs"
                          [attr.datetime]="conversation.lastMessage.createdAt"
                          [attr.title]="exact(conversation)"
                          >{{ ago(conversation) }}</time
                        >
                      </span>
                      <span class="flex items-center gap-2">
                        <span
                          class="truncate text-xs"
                          [class.text-muted-foreground]="!conversation.unread"
                          [class.font-medium]="conversation.unread"
                        >
                          @if (conversation.lastMessage.fromMe) {
                            Vous :
                          }
                          {{ conversation.lastMessage.body }}
                        </span>
                        @if (conversation.status === 'request' && conversation.initiatedByMe) {
                          <span hlmBadge variant="outline" class="shrink-0">En attente</span>
                        }
                        @if (conversation.unread) {
                          <span
                            class="bg-primary size-2 shrink-0 rounded-full"
                            aria-hidden="true"
                          ></span>
                          <span class="sr-only">, non lue</span>
                        }
                      </span>
                    </span>
                  </a>
                </li>
              }
            </ul>
            @if (nextCursor()) {
              <button
                hlmBtn
                variant="ghost"
                size="sm"
                type="button"
                class="mt-2 w-full"
                [disabled]="loadingMore()"
                (click)="loadMore()"
              >
                {{ loadingMore() ? 'Chargement…' : 'Plus de conversations' }}
              </button>
            }
          }
        }
      }
      @if (box() === 'requests') {
        <a
          class="text-muted-foreground mt-3 block px-2 text-xs underline-offset-4 hover:underline"
          routerLink="/messages"
          [queryParams]="{ boite: 'ignorees' }"
          >Demandes ignorées</a
        >
      } @else if (box() === 'ignored') {
        <a
          class="text-muted-foreground mt-3 block px-2 text-xs underline-offset-4 hover:underline"
          routerLink="/messages"
          [queryParams]="{ boite: 'demandes' }"
          >Retour aux demandes</a
        >
      }
    </div>
  `,
})
export class ConversationList {
  private readonly api = inject(MessagingApi);
  protected readonly unread = inject(UnreadStore);

  /** La conversation ouverte, mise en évidence. */
  readonly selectedId = input<string | null>(null);

  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly box = computed<Box>(() => BOXES[this.query().get('boite') ?? ''] ?? 'inbox');
  protected readonly boxParams = computed(() => {
    const boite = this.query().get('boite');
    return boite ? { boite } : {};
  });
  protected readonly emptyText = computed(
    () =>
      ({
        inbox: 'Aucune conversation pour l’instant.',
        requests: 'Aucune demande en attente.',
        ignored: 'Aucune demande ignorée.',
      })[this.box()],
  );

  protected readonly items = signal<Conversation[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly status = signal<Status>('loading');
  protected readonly loadingMore = signal(false);

  constructor() {
    const live = inject(LiveEvents);
    effect(() => {
      // Relue au changement de boîte et à chaque (re)connexion du flux (ADR 0015).
      const box = this.box();
      live.connectedAt();
      untracked(() => void this.reload(box));
    });
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(live.on('message', () => void this.refresh()));
    destroyRef.onDestroy(live.on('conversation', () => void this.refresh()));
  }

  protected async reload(box: Box = this.box()): Promise<void> {
    this.status.set('loading');
    await this.refresh(box);
  }

  /** Relit la première page sans effacer la liste : les messages en direct ne la font pas clignoter. */
  private async refresh(box: Box = this.box()): Promise<void> {
    try {
      const page = await this.api.list(box);
      if (box !== this.box()) {
        return;
      }
      this.items.set(page.items);
      this.nextCursor.set(page.nextCursor);
      this.status.set('ready');
    } catch {
      if (this.status() === 'loading') {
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
      const page = await this.api.list(this.box(), cursor);
      this.items.update((items) => [...items, ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected nameOf(conversation: Conversation): string {
    return conversation.other.name || 'Membre ListenIn';
  }
  protected initialsOf(conversation: Conversation): string {
    return initials(this.nameOf(conversation));
  }
  protected ago(conversation: Conversation): string {
    return timeAgo(conversation.lastMessage.createdAt);
  }
  protected exact(conversation: Conversation): string {
    return exactDate(conversation.lastMessage.createdAt);
  }
}
