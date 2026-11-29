import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMessagesSquare } from '@ng-icons/lucide';
import { HlmEmptyImports } from '@spartan-ng/helm/empty';

/** Le panneau de droite quand aucune conversation n'est ouverte (grand écran). */
@Component({
  selector: 'app-no-conversation',
  imports: [NgIcon, HlmEmptyImports],
  providers: [provideIcons({ lucideMessagesSquare })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex h-full items-center justify-center p-6' },
  template: `
    <hlm-empty>
      <hlm-empty-header>
        <hlm-empty-media variant="icon">
          <ng-icon name="lucideMessagesSquare" aria-hidden="true" />
        </hlm-empty-media>
        <h2 hlmEmptyTitle>Choisissez une conversation</h2>
        <p hlmEmptyDescription>
          Pour écrire à un musicien, ouvrez son profil et choisissez « Écrire ».
        </p>
      </hlm-empty-header>
    </hlm-empty>
  `,
})
export default class NoConversation {}
