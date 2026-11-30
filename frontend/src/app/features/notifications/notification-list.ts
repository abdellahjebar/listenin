import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBell, lucideCheckCheck } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { type AppNotification, NotificationsApi } from '../../core/api/notifications-api';
import { NotificationStore } from '../../core/notifications/notification-store';
import { NotificationItem } from './notification-item';

type Status = 'loading' | 'ready' | 'error';

/**
 * Mes notifications (story 18, ADR 0019), dans le panneau de la barre (ordinateur) et sur la
 * page /notifications (mobile). Les afficher les marque vues : le badge se vide. Onglets
 * « Toutes » et « Non lues », « Tout marquer comme lu », et la suite au bas de la liste.
 */
@Component({
  selector: 'app-notification-list',
  imports: [NgIcon, HlmButtonImports, HlmEmptyImports, HlmSkeletonImports, NotificationItem],
  providers: [provideIcons({ lucideBell, lucideCheckCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div class="flex items-center justify-between gap-2 px-3 pt-1 pb-2">
      <ng-content select="[listTitle]" />
      <button
        hlmBtn
        variant="ghost"
        size="sm"
        type="button"
        class="text-primary -mr-1"
        [disabled]="!hasUnread()"
        (click)="markAllRead()"
      >
        <ng-icon name="lucideCheckCheck" aria-hidden="true" />
        Tout marquer comme lu
      </button>
    </div>

    <div
      role="group"
      aria-label="Filtrer les notifications"
      class="bg-muted text-muted-foreground mx-3 mb-2 grid grid-cols-2 rounded-lg p-0.75"
    >
      @for (option of filters; track option.unread) {
        <button
          type="button"
          class="aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring/50 rounded-md px-2 py-1 text-sm font-medium outline-none focus-visible:ring-3 aria-pressed:shadow-sm"
          [attr.aria-pressed]="unreadOnly() === option.unread"
          (click)="setFilter(option.unread)"
        >
          {{ option.label }}
        </button>
      }
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-1 pb-1" [class]="scrollClass()">
      @switch (status()) {
        @case ('loading') {
          <div role="status" class="flex flex-col gap-2 p-2">
            <span class="sr-only">Chargement des notifications</span>
            @for (row of [1, 2, 3]; track row) {
              <div class="flex gap-3">
                <hlm-skeleton class="size-9 rounded-full" />
                <div class="flex flex-1 flex-col gap-2">
                  <hlm-skeleton class="h-4 w-4/5" />
                  <hlm-skeleton class="h-3 w-1/4" />
                </div>
              </div>
            }
          </div>
        }
        @case ('error') {
          <div role="alert" class="flex flex-col items-start gap-2 p-3">
            <p class="text-destructive text-sm">Vos notifications n'ont pas pu être chargées.</p>
            <button hlmBtn variant="outline" size="sm" type="button" (click)="reload()">
              Réessayer
            </button>
          </div>
        }
        @default {
          @if (items().length === 0) {
            <hlm-empty class="py-8">
              <hlm-empty-header>
                <hlm-empty-media variant="icon">
                  <ng-icon name="lucideBell" aria-hidden="true" />
                </hlm-empty-media>
                <p hlmEmptyTitle class="text-base">
                  {{ unreadOnly() ? 'Tout est lu' : 'Aucune notification' }}
                </p>
                <p hlmEmptyDescription>
                  {{
                    unreadOnly()
                      ? 'Vous avez vu tout ce qui vous attendait.'
                      : 'Les likes, commentaires et demandes de message arriveront ici.'
                  }}
                </p>
              </hlm-empty-header>
            </hlm-empty>
          } @else {
            <ul class="flex flex-col gap-0.5" aria-label="Notifications">
              @for (item of items(); track item.id) {
                <li>
                  <app-notification-item
                    [notification]="item"
                    (opened)="onOpened($event)"
                    (resolved)="drop($event)"
                  />
                </li>
              }
            </ul>
            @if (nextCursor()) {
              <div class="flex justify-center p-2">
                <button
                  hlmBtn
                  variant="ghost"
                  size="sm"
                  type="button"
                  [disabled]="loadingMore()"
                  (click)="loadMore()"
                >
                  {{ loadingMore() ? 'Chargement…' : 'Notifications plus anciennes' }}
                </button>
              </div>
            }
          }
        }
      }
    </div>
  `,
})
export class NotificationList {
  private readonly api = inject(NotificationsApi);
  private readonly store = inject(NotificationStore);

  /** Panneau : hauteur bornée ; page : toute la hauteur disponible. */
  readonly variant = input<'panel' | 'page'>('panel');
  /** Une notification ouverte : le panneau se ferme. */
  readonly navigated = output<void>();

  protected readonly filters = [
    { unread: false, label: 'Toutes' },
    { unread: true, label: 'Non lues' },
  ];
  protected readonly unreadOnly = signal(false);
  protected readonly items = signal<AppNotification[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly status = signal<Status>('loading');
  protected readonly loadingMore = signal(false);
  protected readonly hasUnread = computed(() => this.items().some((item) => !item.read));
  protected readonly scrollClass = computed(() =>
    this.variant() === 'panel' ? 'max-h-[min(28rem,70svh)]' : '',
  );
  /** Le numéro de la dernière lecture : une réponse plus ancienne est ignorée. */
  private request = 0;

  constructor() {
    // À l'ouverture, puis à chaque nouvelle notification : relire, et tout marquer vu.
    effect(() => {
      this.store.version();
      untracked(() => {
        void this.reload();
        void this.store.markSeen();
      });
    });
  }

  protected setFilter(unread: boolean): void {
    if (this.unreadOnly() !== unread) {
      this.unreadOnly.set(unread);
      void this.reload();
    }
  }

  protected async reload(): Promise<void> {
    const request = ++this.request;
    if (this.items().length === 0) {
      this.status.set('loading');
    }
    try {
      const page = await this.api.list(this.unreadOnly());
      if (request === this.request) {
        this.items.set(page.items);
        this.nextCursor.set(page.nextCursor);
        this.status.set('ready');
      }
    } catch {
      if (request === this.request) {
        this.status.set('error');
      }
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) {
      return;
    }
    const request = this.request;
    this.loadingMore.set(true);
    try {
      const page = await this.api.list(this.unreadOnly(), cursor);
      if (request === this.request) {
        this.items.update((items) => [...items, ...page.items]);
        this.nextCursor.set(page.nextCursor);
      }
    } finally {
      this.loadingMore.set(false);
    }
  }

  protected async markAllRead(): Promise<void> {
    const before = this.items();
    this.items.update((items) =>
      this.unreadOnly() ? [] : items.map((item) => ({ ...item, read: true })),
    );
    try {
      await this.api.markAllRead();
    } catch {
      this.items.set(before);
    }
  }

  protected onOpened(id: string): void {
    this.items.update((items) =>
      items.map((item) => (item.id === id ? { ...item, read: true } : item)),
    );
    this.navigated.emit();
  }

  protected drop(id: string): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
  }
}
