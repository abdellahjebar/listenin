import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideBan, lucideEllipsis, lucideMessageCircle } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmAlertDialog, HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialog, HlmDialogImports } from '@spartan-ng/helm/dialog';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { toApiFailure } from '../../core/api/api-failure';
import { MessagingApi } from '../../core/api/messaging-api';
import { MESSAGE_MAX } from '../messages/conversation-view';

/**
 * Sur le profil d'un musicien (story 16) : « Écrire » ouvre la conversation existante, ou un
 * premier message, qui devient une demande ; le menu propose de le bloquer ou de le débloquer.
 */
@Component({
  selector: 'app-musician-actions',
  imports: [
    NgIcon,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmDialogImports,
    HlmDropdownMenuImports,
    HlmSpinnerImports,
    HlmTextareaImports,
  ],
  providers: [provideIcons({ lucideBan, lucideEllipsis, lucideMessageCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-2' },
  template: `
    @if (blocked()) {
      <p class="text-muted-foreground text-sm">Vous avez bloqué {{ name() }}.</p>
      <button
        hlmBtn
        variant="outline"
        size="sm"
        type="button"
        [disabled]="busy()"
        (click)="unblock()"
      >
        Débloquer
      </button>
    } @else {
      <button hlmBtn type="button" [disabled]="busy()" (click)="write()">
        <ng-icon name="lucideMessageCircle" aria-hidden="true" />
        Écrire
      </button>
      <button
        hlmBtn
        variant="ghost"
        size="icon"
        type="button"
        align="start"
        [attr.aria-label]="'Plus d’actions pour ' + name()"
        [hlmDropdownMenuTrigger]="menu"
      >
        <ng-icon name="lucideEllipsis" aria-hidden="true" />
      </button>
      <ng-template #menu>
        <hlm-dropdown-menu class="min-w-48">
          <button
            hlmDropdownMenuItem
            variant="destructive"
            type="button"
            (click)="confirmBlock.open()"
          >
            <ng-icon name="lucideBan" aria-hidden="true" />
            Bloquer {{ name() }}
          </button>
        </hlm-dropdown-menu>
      </ng-template>
    }

    <hlm-dialog #composer>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-lg">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Écrire à {{ name() }}</h2>
          <p hlmDialogDescription>
            Votre message arrivera dans ses demandes : vous pourrez écrire de nouveau quand
            {{ name() }} l'aura acceptée.
          </p>
        </hlm-dialog-header>
        <form class="flex flex-col gap-2" (submit)="$event.preventDefault(); send()">
          <label class="sr-only" for="first-message">Votre message à {{ name() }}</label>
          <textarea
            id="first-message"
            hlmTextarea
            rows="4"
            class="resize-none"
            placeholder="Présentez-vous et dites ce que vous cherchez…"
            [attr.aria-invalid]="tooLong() || null"
            [value]="draft()"
            (input)="draft.set($any($event.target).value)"
          ></textarea>
          <p
            class="text-muted-foreground text-xs tabular-nums"
            [class.text-destructive]="tooLong()"
          >
            {{ draft().length }}/{{ max }}
          </p>
          @if (sendError(); as message) {
            <p role="alert" class="text-destructive text-sm">{{ message }}</p>
          }
          <div class="flex justify-end gap-2">
            <button hlmBtn variant="outline" type="button" (click)="composerDialog().close()">
              Annuler
            </button>
            <button hlmBtn type="submit" [disabled]="!canSend()">
              @if (sending()) {
                <hlm-spinner aria-hidden="true" />
              }
              Envoyer
            </button>
          </div>
        </form>
      </hlm-dialog-content>
    </hlm-dialog>

    <hlm-alert-dialog #confirmBlock>
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx">
        <hlm-alert-dialog-header>
          <h2 hlmAlertDialogTitle>Bloquer {{ name() }} ?</h2>
          <p hlmAlertDialogDescription>
            {{ name() }} ne pourra plus vous écrire, et n'en sera pas averti. Vous pourrez le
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
export class MusicianActions {
  private readonly api = inject(MessagingApi);
  private readonly router = inject(Router);
  protected readonly composerDialog = viewChild.required<HlmDialog>('composer');
  private readonly blockDialog = viewChild.required<HlmAlertDialog>('confirmBlock');

  readonly memberId = input.required<string>();
  readonly name = input.required<string>();

  protected readonly max = MESSAGE_MAX;
  protected readonly blocked = signal(false);
  protected readonly busy = signal(false);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly tooLong = computed(() => this.draft().length > MESSAGE_MAX);
  protected readonly canSend = computed(
    () => !this.sending() && this.draft().trim().length > 0 && !this.tooLong(),
  );

  constructor() {
    effect(() => {
      const memberId = this.memberId();
      untracked(() => void this.loadBlocked(memberId));
    });
  }

  private async loadBlocked(memberId: string): Promise<void> {
    try {
      const blocks = await this.api.blocks();
      this.blocked.set(blocks.some((block) => block.memberId === memberId));
    } catch {
      this.blocked.set(false);
    }
  }

  /** La conversation existante s'ouvre ; sinon, un premier message. */
  protected async write(): Promise<void> {
    this.busy.set(true);
    try {
      const conversation = await this.api.withMember(this.memberId());
      await this.router.navigate(['/messages', conversation.id]);
    } catch (error) {
      if (toApiFailure(error).status === 404) {
        this.draft.set('');
        this.sendError.set(null);
        this.composerDialog().open();
      } else {
        toast("La messagerie n'a pas pu être ouverte", {
          description: 'Réessayez dans un instant.',
        });
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async send(): Promise<void> {
    if (!this.canSend()) {
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    try {
      const { conversation } = await this.api.writeTo(this.memberId(), this.draft().trim());
      this.composerDialog().close();
      toast('Message envoyé', { description: `Il attend dans les demandes de ${this.name()}.` });
      await this.router.navigate(['/messages', conversation.id]);
    } catch (error) {
      const status = toApiFailure(error).status;
      this.sendError.set(
        status === 429
          ? 'Trop de messages aujourd’hui : réessayez plus tard.'
          : status === 404
            ? `${this.name()} n'est pas joignable.`
            : "Votre message n'a pas pu être envoyé.",
      );
    } finally {
      this.sending.set(false);
    }
  }

  protected async block(): Promise<void> {
    this.blockDialog().close();
    await this.toggleBlock(true);
  }

  protected async unblock(): Promise<void> {
    await this.toggleBlock(false);
  }

  private async toggleBlock(block: boolean): Promise<void> {
    this.busy.set(true);
    try {
      await (block ? this.api.block(this.memberId()) : this.api.unblock(this.memberId()));
      this.blocked.set(block);
      toast(block ? `${this.name()} est bloqué` : `${this.name()} est débloqué`);
    } catch {
      toast("L'action n'a pas pu aboutir", { description: 'Réessayez dans un instant.' });
    } finally {
      this.busy.set(false);
    }
  }
}
