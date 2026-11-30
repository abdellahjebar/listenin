import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HlmAvatar, HlmAvatarFallback, HlmAvatarImage } from '@spartan-ng/helm/avatar';
import { initials } from './initials';

/** Les tailles servies par l'API (ADR 0020). */
export type PhotoSize = 96 | 256 | 512;

/** L'adresse d'une photo de profil, ou null sans photo. */
export function photoUrl(
  memberId: string,
  photoVersion: string | null | undefined,
  size: PhotoSize = 96,
): string | null {
  return photoVersion
    ? `/api/profiles/${memberId}/photo/${photoVersion}${size === 96 ? '' : `?size=${size}`}`
    : null;
}

/**
 * L'avatar d'un membre (ADR 0020) : sa photo, sinon ses initiales (aussi si l'image ne se charge
 * pas). C'est l'Avatar de Spartan lui-même : les classes et `size` s'appliquent comme sur
 * `hlm-avatar`. Décoratif par défaut (le nom est écrit à côté) ; `label` le nomme sinon.
 */
@Component({
  selector: 'app-member-avatar',
  imports: [HlmAvatarImage, HlmAvatarFallback],
  hostDirectives: [{ directive: HlmAvatar, inputs: ['size'] }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src(); as src) {
      <img hlmAvatarImage [src]="src" [alt]="label()" loading="lazy" decoding="async" />
    }
    <span hlmAvatarFallback [class]="fallbackClass()" [attr.aria-hidden]="label() ? null : true">{{
      memberInitials()
    }}</span>
  `,
})
export class MemberAvatar {
  readonly memberId = input.required<string>();
  readonly name = input.required<string>();
  readonly photoVersion = input<string | null | undefined>(null);
  /** 96 px pour les petits avatars (deux fois 40 px), 256 px pour la fiche de profil. */
  readonly photoSize = input<PhotoSize>(96);
  /** Texte alternatif ; vide (décoratif) quand le nom est écrit à côté. */
  readonly label = input('');
  /** Classes des initiales (taille du texte, police des titres). */
  readonly fallbackClass = input('');

  protected readonly src = computed(() =>
    photoUrl(this.memberId(), this.photoVersion(), this.photoSize()),
  );
  protected readonly memberInitials = computed(() => initials(this.name()));
}
