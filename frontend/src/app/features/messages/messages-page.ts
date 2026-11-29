import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ConversationList } from './conversation-list';

/**
 * « Messages » (story 16) : liste et détail adaptatifs (ADR 0015, choix 2 A). Sur grand écran,
 * la liste et la conversation côte à côte ; sur petit écran, l'une ou l'autre, avec un retour
 * vers la liste. `/messages/:id` reste une vraie adresse dans les deux cas. Disposition inspirée
 * de « FullMessenger » de chatcn (MIT), sans reprise de code.
 */
@Component({
  selector: 'app-messages-page',
  imports: [RouterOutlet, ConversationList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="bg-card grid h-[calc(100svh-11.5rem-1px-env(safe-area-inset-bottom))] min-h-96 md:h-[calc(100svh-7.5rem-1px)] overflow-hidden rounded-xl border md:grid-cols-[20rem_minmax(0,1fr)]"
    >
      <section
        aria-labelledby="messages-title"
        class="min-h-0 flex-col md:flex md:border-e"
        [class.flex]="!selectedId()"
        [class.hidden]="selectedId()"
      >
        <h1 id="messages-title" class="px-4 pt-4 text-xl font-display font-bold">Messages</h1>
        <app-conversation-list class="min-h-0 flex-1" [selectedId]="selectedId()" />
      </section>
      <div class="min-h-0 md:block" [class.hidden]="!selectedId()">
        <router-outlet />
      </div>
    </div>
  `,
})
export default class MessagesPage {
  private readonly router = inject(Router);

  /** La conversation ouverte, lue dans l'adresse (`/messages/:id`). */
  protected readonly selectedId = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.openId()),
    ),
    { initialValue: this.openId() },
  );

  private openId(): string | null {
    return /^\/messages\/([0-9a-f]{24})/.exec(this.router.url)?.[1] ?? null;
  }
}
