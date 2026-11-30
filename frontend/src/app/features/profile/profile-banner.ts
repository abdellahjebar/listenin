import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const BARS = 64;

/** Un nombre pseudo-aléatoire reproductible à partir d'une graine (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Le bandeau d'un profil : un dégradé sarcelle et une forme d'onde propre au membre, tirée de
 * son identifiant. Unique, reconnaissable, sans image à envoyer (l'envoi d'une photo viendra
 * avec son propre ADR). Purement décoratif.
 */
@Component({
  selector: 'app-profile-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block overflow-hidden bg-linear-to-br from-logo via-primary to-primary',
    'aria-hidden': 'true',
  },
  template: `
    <svg class="block size-full" viewBox="0 0 640 160" preserveAspectRatio="none">
      @for (bar of bars(); track $index) {
        <rect
          [attr.x]="bar.x"
          [attr.y]="80 - bar.h / 2"
          width="5"
          [attr.height]="bar.h"
          rx="2.5"
          [attr.class]="bar.accent ? 'fill-highlight' : 'fill-white/25'"
        />
      }
    </svg>
  `,
})
export class ProfileBanner {
  /** L'identifiant du membre : la même onde à chaque visite. */
  readonly seed = input.required<string>();

  protected readonly bars = computed(() => {
    const random = seeded(parseInt(this.seed().slice(-8), 16) || 1);
    const accent = Math.floor(random() * BARS);
    return Array.from({ length: BARS }, (_, i) => {
      // Une enveloppe douce, comme une phrase musicale, avec du grain.
      const envelope = 0.35 + 0.65 * Math.abs(Math.sin((i / BARS) * Math.PI * (1.5 + random())));
      return {
        x: i * 10 + 2.5,
        h: Math.max(8, envelope * (40 + random() * 100)),
        accent: i === accent,
      };
    });
  });
}
