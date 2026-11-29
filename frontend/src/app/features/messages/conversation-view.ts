import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBubbleImports } from '@spartan-ng/helm/bubble';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmMessageImports } from '@spartan-ng/helm/message';
import { HlmMessageScrollerImports } from '@spartan-ng/helm/message-scroller';
import { HlmSkeletonImports } from '@spartan-ng/helm/skeleton';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { toApiFailure } from '../../core/api/api-failure';
import { type ChatMessage, type Conversation, MessagingApi } from '../../core/api/messaging-api';
import { LiveEvents } from '../../core/live/live-events';
import { UnreadStore } from '../../core/messaging/unread-store';
import { initials } from '../../shared/initials';
import { exactDate, timeAgo } from '../../shared/relative-time';

export const MESSAGE_MAX = 2000;

type Status = 'loading' | 'ready' | 'error' | 'missing';

/**
 * Une conversation (story 16, ADR 0015) : les messages dans le Message Scroller de Spartan
 * (rôle `log`, nouveaux messages annoncés poliment), les plus anciens chargés au-dessus ; la
 * bannière d'une demande reçue (accepter avant de répondre, ignorer, bloquer) ; la zone
 * d'écriture une fois la conversation acceptée. Mise à jour en direct par le flux d'événements.
 */
@Component({
  selector: 'app-conversation-view',
  imports: [
    NgIcon,
    RouterLink,
    HlmAlertDialogImports,
    HlmAvatarImports,
    HlmBubbleImports,
    HlmButtonImports,
    HlmMessageImports,
    HlmMessageScrollerImports,
    HlmSkeletonImports,
    HlmSpinnerImports,
    HlmTextareaImports,
  ],
  providers: [provideIcons({ lucideArrowLeft })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full min-h-0 flex-col' },
  template: `
    @switch (status()) {
      @case ('loading') {
        <div class="flex flex-col gap-3 p-4" aria-hidden="true">
          <hlm-skeleton class="h-8 w-48" />
          <hlm-skeleton class="h-12 w-2/3" />
          <hlm-skeleton class="ml-auto h-12 w-1/2" />
        </div>
        <p class="sr-only" role="status">Chargement de la conversation…</p>
      }
      @case ('missing') {
        <div class="flex flex-col items-start gap-3 p-6">
          <h2 class="text-lg font-semibold">Conversation introuvable</h2>
          <a hlmBtn variant="outline" routerLink="/messages">Retour aux messages</a>
        </div>
      }
      @case ('error') {
        <div role="alert" class="flex flex-col items-start gap-3 p-6">
          <p class="text-destructive">La conversation n'a pas pu être chargée.</p>
          <button hlmBtn variant="outline" type="button" (click)="load()">Réessayer</button>
        </div>
      }
      @default {
        @if (conversation(); as conversation) {
          <header class="flex items-center gap-3 border-b px-4 py-3">
            <a
              hlmBtn
              variant="ghost"
              size="icon-sm"
              class="md:hidden"
              routerLink="/messages"
              aria-label="Retour aux conversations"
            >
              <ng-icon name="lucideArrowLeft" aria-hidden="true" />
            </a>
            <hlm-avatar aria-hidden="true">
              <span hlmAvatarFallback>{{ otherInitials() }}</span>
            </hlm-avatar>
            <h2 class="min-w-0 truncate font-semibold">
              <a
                class="hover:underline"
                [routerLink]="['/musiciens', conversation.other.memberId]"
                >{{ otherName() }}</a
              >
            </h2>
          </header>

          <div class="relative min-h-0 flex-1" hlmMessageScrollerProvider [autoScroll]="true">
            <div hlmMessageScroller class="h-full">
              <div
                hlmMessageScrollerViewport
                class="px-4 py-4"
                [aria-label]="'Messages avec ' + otherName()"
              >
                <div hlmMessageScrollerContent class="gap-2">
                  @if (olderCursor()) {
                    <button
                      hlmBtn
                      variant="ghost"
                      size="sm"
                      type="button"
                      class="self-center"
                      [disabled]="loadingOlder()"
                      (click)="loadOlder()"
                    >
                      {{ loadingOlder() ? 'Chargement…' : 'Messages plus anciens' }}
                    </button>
                  }
                  @for (message of messages(); track message.id) {
                    <div hlmMessageScrollerItem [messageId]="message.id">
                      <div hlmMessage [align]="message.fromMe ? 'end' : 'start'">
                        <div hlmMessageContent>
                          <div hlmBubble [variant]="message.fromMe ? 'default' : 'muted'">
                            <div hlmBubbleContent class="break-words whitespace-pre-line">
                              <span class="sr-only"
                                >{{ message.fromMe ? 'Vous' : otherName() }} :
                              </span>
                              {{ message.body }}
                            </div>
                          </div>
                          <div hlmMessageFooter>
                            <time
                              class="text-muted-foreground text-xs"
                              [attr.datetime]="message.createdAt"
                              [attr.title]="exact(message)"
                              >{{ ago(message) }}</time
                            >
                          </div>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              </div>
              <button hlmMessageScrollerButton aria-label="Aller aux derniers messages"></button>
            </div>
          </div>

          <footer class="border-t p-3">
            @if (conversation.blockedByMe) {
              <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p class="text-muted-foreground">Vous avez bloqué {{ otherName() }}.</p>
                <button hlmBtn variant="outline" size="sm" type="button" (click)="unblock()">
                  Débloquer
                </button>
              </div>
            } @else if (conversation.status === 'request' && !conversation.initiatedByMe) {
              <div class="flex flex-col gap-2">
                <p class="text-sm">
                  {{ otherName() }} vous a écrit. Acceptez pour lui répondre ; {{ otherName() }} ne
                  saura pas si vous ignorez sa demande.
                </p>
                <div class="flex flex-wrap gap-2">
                  <button hlmBtn size="sm" type="button" [disabled]="acting()" (click)="accept()">
                    Accepter
                  </button>
                  @if (!conversation.ignoredByMe) {
                    <button
                      hlmBtn
                      variant="outline"
                      size="sm"
                      type="button"
                      [disabled]="acting()"
                      (click)="ignore()"
                    >
                      Ignorer
                    </button>
                  }
                  <button
                    hlmBtn
                    variant="ghost"
                    size="sm"
                    type="button"
                    class="text-destructive"
                    [disabled]="acting()"
                    (click)="confirmBlock.open()"
                  >
                    Bloquer
                  </button>
                </div>
              </div>
            } @else if (conversation.status === 'request') {
              <p class="text-muted-foreground text-sm">
                Demande envoyée. Vous pourrez écrire de nouveau quand {{ otherName() }} l'aura
                acceptée.
              </p>
            } @else {
              <form class="flex items-end gap-2" (submit)="$event.preventDefault(); send()">
                <label class="sr-only" for="message-input">Votre message à {{ otherName() }}</label>
                <textarea
                  #input
                  id="message-input"
                  hlmTextarea
                  rows="1"
                  class="max-h-40 min-h-9 flex-1 resize-none"
                  placeholder="Écrire un message…"
                  aria-describedby="message-help"
                  [attr.aria-invalid]="tooLong() || null"
                  [value]="draft()"
                  (input)="draft.set($any($event.target).value)"
                  (keydown.enter)="onEnter($any($event))"
                ></textarea>
                <button hlmBtn type="submit" [disabled]="!canSend()">
                  @if (sending()) {
                    <hlm-spinner aria-hidden="true" />
                  }
                  Envoyer
                </button>
              </form>
              <p id="message-help" class="text-muted-foreground mt-1 text-xs">
                Entrée pour envoyer, Maj+Entrée pour aller à la ligne.
                @if (draft().length > max * 0.9) {
                  <span class="tabular-nums" [class.text-destructive]="tooLong()">
                    {{ draft().length }}/{{ max }}
                  </span>
                }
              </p>
              @if (sendError(); as message) {
                <p role="alert" class="text-destructive mt-1 text-sm">{{ message }}</p>
              }
            }
          </footer>
        }
      }
    }

    <hlm-alert-dialog #confirmBlock>
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx">
        <hlm-alert-dialog-header>
          <h2 hlmAlertDialogTitle>Bloquer {{ otherName() }} ?</h2>
          <p hlmAlertDialogDescription>
            {{ otherName() }} ne pourra plus vous écrire, et n'en sera pas averti. Vous pourrez le
            débloquer plus tard.
          </p>
        </hlm-alert-dialog-header>
        <hlm-alert-dialog-footer>
          <button hlmAlertDialogCancel variant="outline">Annuler</button>
          <button hlmAlertDialogAction variant="destructive" (click)="block()">Bloquer</button>
        </hlm-alert-dialog-footer>
      </hlm-alert-dialog-content>
    </hlm-alert-dialog>
  `,
})
export default class ConversationView {
  private readonly api = inject(MessagingApi);
  private readonly unread = inject(UnreadStore);
  private readonly router = inject(Router);
  private readonly input = viewChild<ElementRef<HTMLTextAreaElement>>('input');
  private readonly blockDialog = viewChild.required<HlmAlertDialog>('confirmBlock');

  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly conversationId = computed(() => this.params().get('id') ?? '');

  protected readonly max = MESSAGE_MAX;
  protected readonly status = signal<Status>('loading');
  protected readonly conversation = signal<Conversation | null>(null);
  /** Du plus ancien au plus récent, dans l'ordre de lecture. */
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly olderCursor = signal<string | null>(null);
  protected readonly loadingOlder = signal(false);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly acting = signal(false);

  protected readonly otherName = computed(
    () => this.conversation()?.other.name || 'Membre ListenIn',
  );
  protected readonly otherInitials = computed(() => initials(this.otherName()));
  protected readonly tooLong = computed(() => this.draft().length > MESSAGE_MAX);
  protected readonly canSend = computed(
    () => !this.sending() && this.draft().trim().length > 0 && !this.tooLong(),
  );

  constructor() {
    const live = inject(LiveEvents);
    effect(() => {
      // Relue à l'ouverture d'une autre conversation et à chaque (re)connexion du flux.
      const id = this.conversationId();
      live.connectedAt();
      untracked(() => void this.load(id));
    });
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(
      live.on('message', ({ message }) => {
        if (message.conversationId === this.conversationId()) {
          this.append(message);
          if (!message.fromMe) {
            void this.markRead();
          }
        }
      }),
    );
    destroyRef.onDestroy(
      live.on('conversation', ({ conversationId }) => {
        if (conversationId === this.conversationId()) {
          void this.refreshConversation();
        }
      }),
    );
  }

  protected async load(id: string = this.conversationId()): Promise<void> {
    this.status.set('loading');
    try {
      const [conversation, page] = await Promise.all([this.api.get(id), this.api.messages(id)]);
      if (id !== this.conversationId()) {
        return;
      }
      this.conversation.set(conversation);
      this.messages.set([...page.items].reverse());
      this.olderCursor.set(page.nextCursor);
      this.status.set('ready');
      if (conversation.unread) {
        void this.markRead();
      }
    } catch (error) {
      this.status.set(toApiFailure(error).status === 404 ? 'missing' : 'error');
    }
  }

  private async refreshConversation(): Promise<void> {
    try {
      this.conversation.set(await this.api.get(this.conversationId()));
    } catch {
      // L'écran garde l'état connu ; la prochaine action le relira.
    }
  }

  private append(message: ChatMessage): void {
    this.messages.update((messages) =>
      messages.some((item) => item.id === message.id) ? messages : [...messages, message],
    );
  }

  private async markRead(): Promise<void> {
    try {
      await this.api.markRead(this.conversationId());
      await this.unread.refresh();
    } catch {
      // Sans gravité : la conversation restera marquée non lue.
    }
  }

  protected async loadOlder(): Promise<void> {
    const cursor = this.olderCursor();
    if (!cursor || this.loadingOlder()) {
      return;
    }
    this.loadingOlder.set(true);
    try {
      const page = await this.api.messages(this.conversationId(), cursor);
      this.messages.update((messages) => [...[...page.items].reverse(), ...messages]);
      this.olderCursor.set(page.nextCursor);
    } finally {
      this.loadingOlder.set(false);
    }
  }

  /** Entrée envoie ; Maj+Entrée va à la ligne. */
  protected onEnter(event: KeyboardEvent): void {
    if (!event.shiftKey) {
      event.preventDefault();
      void this.send();
    }
  }

  protected async send(): Promise<void> {
    if (!this.canSend()) {
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    try {
      this.append(await this.api.send(this.conversationId(), this.draft().trim()));
      this.draft.set('');
    } catch (error) {
      const status = toApiFailure(error).status;
      this.sendError.set(
        status === 429
          ? 'Trop de messages en peu de temps : réessayez dans une minute.'
          : status === 404
            ? `${this.otherName()} n'est plus joignable.`
            : "Votre message n'a pas pu être envoyé.",
      );
    } finally {
      this.sending.set(false);
      this.input()?.nativeElement.focus();
    }
  }

  protected async accept(): Promise<void> {
    await this.act(async () => {
      await this.api.accept(this.conversationId());
      await this.refreshConversation();
      await this.unread.refresh();
      toast('Demande acceptée');
      setTimeout(() => this.input()?.nativeElement.focus());
    });
  }

  protected async ignore(): Promise<void> {
    await this.act(async () => {
      await this.api.ignore(this.conversationId());
      await this.unread.refresh();
      toast('Demande ignorée', { description: 'Retrouvez-la dans « Demandes ignorées ».' });
      await this.router.navigate(['/messages'], { queryParams: { boite: 'demandes' } });
    });
  }

  protected async block(): Promise<void> {
    this.blockDialog().close();
    const memberId = this.conversation()?.other.memberId;
    if (memberId) {
      await this.act(async () => {
        await this.api.block(memberId);
        await this.refreshConversation();
        await this.unread.refresh();
        toast(`${this.otherName()} est bloqué`);
      });
    }
  }

  protected async unblock(): Promise<void> {
    const memberId = this.conversation()?.other.memberId;
    if (memberId) {
      await this.act(async () => {
        await this.api.unblock(memberId);
        await this.refreshConversation();
        toast(`${this.otherName()} est débloqué`);
      });
    }
  }

  private async act(action: () => Promise<void>): Promise<void> {
    this.acting.set(true);
    try {
      await action();
    } catch {
      toast("L'action n'a pas pu aboutir", { description: 'Réessayez dans un instant.' });
    } finally {
      this.acting.set(false);
    }
  }

  protected ago(message: ChatMessage): string {
    return timeAgo(message.createdAt);
  }
  protected exact(message: ChatMessage): string {
    return exactDate(message.createdAt);
  }
}
