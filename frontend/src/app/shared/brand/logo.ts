import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LOGO_DOT, LOGO_GAP, LOGO_TEAL, LOGO_VIEWBOX } from './logo-paths';

let nextId = 0;

/**
 * Le symbole « Li » de ListenIn : le l et le i, et la note ambre (ADR 0017). Ses couleurs
 * suivent le thème (`--logo`, `--highlight`). Décoratif par défaut : le lien ou le texte
 * voisin porte le nom ; `label` le rend porteur de sens à lui seul.
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block shrink-0' },
  template: `
    <svg
      class="block h-full w-auto"
      xmlns="http://www.w3.org/2000/svg"
      [attr.viewBox]="viewBox"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label()"
      [attr.aria-hidden]="label() ? null : 'true'"
      focusable="false"
    >
      <defs>
        <mask
          [attr.id]="maskId"
          maskUnits="userSpaceOnUse"
          x="343"
          y="298"
          width="338"
          height="430"
        >
          <rect x="343" y="298" width="338" height="430" fill="#fff" />
          <path fill="#000" [attr.d]="gap" />
        </mask>
      </defs>
      <path class="fill-logo" [attr.mask]="'url(#' + maskId + ')'" [attr.d]="teal" />
      <path class="fill-highlight" [attr.d]="dot" />
    </svg>
  `,
})
export class Logo {
  /** Nom accessible, quand le logo est seul à porter le sens. */
  readonly label = input<string | null>(null);

  protected readonly viewBox = LOGO_VIEWBOX;
  protected readonly teal = LOGO_TEAL;
  protected readonly dot = LOGO_DOT;
  protected readonly gap = LOGO_GAP;
  /** Un identifiant par logo : plusieurs logos sur la même page gardent chacun leur masque. */
  protected readonly maskId = `li-gap-${++nextId}`;
}
