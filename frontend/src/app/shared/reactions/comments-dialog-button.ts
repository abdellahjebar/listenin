import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMessageCircle } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDialogImports } from '@spartan-ng/helm/dialog';
import type { Track } from '../../core/api/tracks-api';
import { CommentThread } from './comment-thread';

/**
 * Les commentaires d'une piste depuis une ligne du lecteur (profils, Mes pistes), où la place
 * manque pour déplier le fil : le bouton, avec le compteur, ouvre une boîte de dialogue.
 */
@Component({
  selector: 'app-comments-dialog-button',
  imports: [NgIcon, HlmButtonImports, HlmDialogImports, CommentThread],
  providers: [provideIcons({ lucideMessageCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <hlm-dialog (stateChanged)="$event === 'open' && focusThread()">
      <button
        hlmDialogTrigger
        hlmBtn
        variant="ghost"
        size="sm"
        type="button"
        class="text-muted-foreground tabular-nums"
        [attr.aria-label]="label()"
      >
        <ng-icon name="lucideMessageCircle" aria-hidden="true" />
        <span aria-hidden="true">{{ count() }}</span>
      </button>
      <hlm-dialog-content *hlmDialogPortal="let ctx" class="sm:max-w-lg">
        <hlm-dialog-header>
          <h2 hlmDialogTitle>Commentaires</h2>
          <p hlmDialogDescription>« {{ track().title }} »</p>
        </hlm-dialog-header>
        <app-comment-thread
          class="max-h-[60vh] overflow-y-auto"
          [targetId]="track().id"
          [targetLabel]="track().title"
          (countChange)="count.set(count() + $event)"
        />
      </hlm-dialog-content>
    </hlm-dialog>
  `,
})
export class CommentsDialogButton {
  readonly track = input.required<Pick<Track, 'id' | 'title' | 'commentCount'>>();

  protected readonly count = linkedSignal(() => this.track().commentCount);
  protected readonly label = computed(
    () => `Commentaires « ${this.track().title} », ${this.count()}`,
  );
  private readonly thread = viewChild(CommentThread);

  protected focusThread(): void {
    setTimeout(() => this.thread()?.focusInput());
  }
}
