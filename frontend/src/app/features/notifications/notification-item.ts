import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { MessagingApi } from '../../core/api/messaging-api';
import { type AppNotification, NotificationsApi } from '../../core/api/notifications-api';
import { UnreadStore } from '../../core/messaging/unread-store';
import { exactDate, timeAgo } from '../../shared/relative-time';
import { notificationLink, notificationSentence } from './notification-text';
import { MemberAvatar } from '../../shared/member-avatar';

/**
 * Une notification (story 18, ADR 0019) : qui, quoi, quand, l'extrait encadré d'un commentaire
 * ou d'une demande, Accepter et Ignorer pour une demande. Point sarcelle tant qu'elle n'est pas
 * lue, doublé d'un texte pour les lecteurs d'écran. Mise en page inspirée d'un menu de
 * notifications de 21st.dev, sans reprise de code.
 */
@Component({
  selector: 'app-notification-item',
  imports: [MemberAvatar, RouterLink, HlmButtonImports],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'hover:bg-muted/60 relative flex gap-3 rounded-md px-3 py-2.5',
    '[class.bg-accent/40]': '!notification().read',
  },
  template: `
    <app-member-avatar
      class="size-9 shrink-0"
      fallbackClass="text-xs"
      [memberId]="actor()?.memberId ?? ''"
      [name]="actor()?.name ?? ''"
      [photoVersion]="actor()?.photoVersion"
    />

    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
      <a
        class="focus-visible:ring-ring/50 rounded-sm text-sm leading-snug outline-none after:absolute after:inset-0 focus-visible:ring-3"
        [routerLink]="link().path"
        [queryParams]="link().query"
        (click)="open()"
      >
        <!-- Chaque morceau dans son span : aucun espace parasite entre eux. -->
        @for (part of sentence(); track $index) {
          <span [class.font-semibold]="part.strong">{{ part.text }}</span>
        }
        @if (!notification().read) {
          <span class="sr-only">, non lue</span>
        }
      </a>
      <time
        class="text-muted-foreground text-xs"
        [attr.datetime]="notification().updatedAt"
        [title]="exact()"
        >{{ ago() }}</time
      >
      @if (notification().excerpt) {
        <p
          class="bg-muted/60 text-muted-foreground rounded-md border px-2.5 py-1.5 text-xs leading-relaxed break-words whitespace-pre-line"
        >
          {{ notification().excerpt }}
        </p>
      }
      @if (notification().type === 'message_request') {
        <div class="relative z-10 flex gap-2 pt-0.5">
          <button hlmBtn size="sm" type="button" [disabled]="busy()" (click)="accept()">
            Accepter
          </button>
          <button
            hlmBtn
            size="sm"
            variant="outline"
            type="button"
            [disabled]="busy()"
            (click)="ignore()"
          >
            Ignorer
          </button>
        </div>
      }
    </div>

    @if (!notification().read) {
      <span class="bg-primary mt-1.5 size-2 shrink-0 rounded-full" aria-hidden="true"></span>
    }
  `,
})
export class NotificationItem {
  private readonly api = inject(NotificationsApi);
  private readonly messaging = inject(MessagingApi);
  private readonly unread = inject(UnreadStore);
  private readonly router = inject(Router);

  readonly notification = input.required<AppNotification>();
  /** Un clic : la notification est lue, la page change (le panneau se ferme). */
  readonly opened = output<string>();
  /** Une demande acceptée ou ignorée : la notification disparaît. */
  readonly resolved = output<string>();

  protected readonly busy = signal(false);
  protected readonly sentence = computed(() => notificationSentence(this.notification()));
  protected readonly link = computed(() => notificationLink(this.notification()));
  /** Le membre le plus récent : son avatar représente la notification. */
  protected readonly actor = computed(() => this.notification().actors[0] ?? null);
  protected readonly ago = computed(() => timeAgo(this.notification().updatedAt));
  protected readonly exact = computed(() => exactDate(this.notification().updatedAt));

  protected open(): void {
    const notification = this.notification();
    if (!notification.read) {
      void this.api.markRead(notification.id).catch(() => undefined);
    }
    this.opened.emit(notification.id);
  }

  protected async accept(): Promise<void> {
    const conversationId = this.notification().target.id;
    await this.act(async () => {
      await this.messaging.accept(conversationId);
      toast('Demande acceptée', {
        action: {
          label: 'Écrire',
          onClick: () => void this.router.navigate(['/messages', conversationId]),
        },
      });
    });
  }

  protected async ignore(): Promise<void> {
    await this.act(async () => {
      await this.messaging.ignore(this.notification().target.id);
      toast('Demande ignorée', { description: 'Retrouvez-la dans « Demandes ignorées ».' });
    });
  }

  private async act(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      void this.unread.refresh();
      this.resolved.emit(this.notification().id);
    } catch {
      toast("L'action n'a pas pu aboutir", { description: 'Réessayez dans un instant.' });
    } finally {
      this.busy.set(false);
    }
  }
}
