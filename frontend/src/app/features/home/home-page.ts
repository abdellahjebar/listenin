import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideHeadphones,
  lucideLockKeyhole,
  lucideMapPin,
  lucidePlay,
  lucideSearch,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { Logo } from '../../shared/brand/logo';

/** Une carte de l'illustration : un musicien **fictif**, jamais un vrai membre (A6). */
interface ShowcaseCard {
  initials: string;
  name: string;
  instrument: string;
  city: string;
  duration: string;
  /** Teinte de l'avatar, parmi les jetons de la marque. */
  tone: string;
  bars: number[];
}

/** Une onde courte et stable (mulberry32), pour que chaque carte ait la sienne. */
function waveform(seed: number, count = 18): number[] {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    const envelope = 0.35 + 0.65 * Math.abs(Math.sin((i / count) * Math.PI * 1.6));
    return Math.round(Math.max(3, envelope * (6 + random() * 12)));
  });
}

const card = (
  initials: string,
  name: string,
  instrument: string,
  city: string,
  duration: string,
  tone: string,
  seed: number,
): ShowcaseCard => ({ initials, name, instrument, city, duration, tone, bars: waveform(seed) });

const BRAND = 'bg-primary text-primary-foreground';
const AMBER = 'bg-highlight text-highlight-foreground';
const DEEP = 'bg-logo text-white';
const SOFT = 'bg-accent text-accent-foreground';

/** Les rangées de l'illustration (1, 2, 2, 2), décalées comme une partition. */
const ROWS: ShowcaseCard[][] = [
  [card('CR', 'Camille Rey', 'Chant', 'Nice', '0:42', BRAND, 3)],
  [
    card('YH', 'Yanis Haddad', 'Batterie', 'Antibes', '1:15', AMBER, 7),
    card('LG', 'Lucie Garnier', 'Violon', 'Menton', '2:03', DEEP, 11),
  ],
  [
    card('TM', 'Théo Marchand', 'Basse', 'Cannes', '0:58', SOFT, 19),
    card('SB', 'Sarah Benoît', 'Piano', 'Grasse', '1:37', BRAND, 23),
  ],
  [
    card('NE', 'Nour El Amrani', 'Oud', 'Nice', '2:21', DEEP, 29),
    card('BR', 'Bastien Roux', 'Production', 'Monaco', '1:04', AMBER, 31),
  ],
];

/**
 * Accueil des visiteurs ; un membre connecté est envoyé sur « Découvrir » (guestGuard).
 * À gauche la promesse et les deux actions, à droite une illustration : des cartes de musiciens
 * fictifs avec leur extrait, décoratives (cachées aux lecteurs d'écran). Mise en page inspirée
 * d'un modèle de page d'accueil (« Gradia »), refaite avec nos composants et nos couleurs, sans
 * reprise de code ni de contenu, et sans faux témoignage.
 */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, NgIcon, HlmButtonImports, Logo],
  providers: [
    provideIcons({ lucideHeadphones, lucideLockKeyhole, lucideMapPin, lucidePlay, lucideSearch }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative isolate flex min-h-svh flex-col overflow-hidden' },
  template: `
    <!-- Fond clair et deux halos de la marque : l'identité sans quitter le thème clair. -->
    <div class="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      <div
        class="bg-primary/12 absolute -top-40 right-[-10%] size-[42rem] rounded-full blur-3xl"
      ></div>
      <div
        class="bg-highlight/15 absolute bottom-[-12rem] left-[-8rem] size-[30rem] rounded-full blur-3xl"
      ></div>
    </div>

    <header class="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
      <a
        routerLink="/"
        class="font-display flex items-center gap-2 text-xl font-bold"
        aria-label="ListenIn, accueil"
      >
        <app-logo class="h-8" />
        <span aria-hidden="true">ListenIn</span>
      </a>
      <nav aria-label="Compte" class="flex items-center gap-2">
        <a hlmBtn variant="ghost" routerLink="/connexion">Se connecter</a>
        <a hlmBtn routerLink="/inscription" class="hidden sm:inline-flex">Créer un compte</a>
      </nav>
    </header>

    <main
      class="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)] items-center gap-10 px-6 pt-6 pb-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pt-0"
    >
      <div class="flex flex-col gap-8">
        <div class="flex flex-col gap-5">
          <p class="text-primary text-sm font-semibold tracking-wide uppercase">
            Le réseau professionnel des musiciens
          </p>
          <h1 class="font-display text-[2.6rem] leading-[1.05] font-bold text-balance sm:text-6xl">
            <span class="block">Écoutez d’abord.&#32;</span>
            <span class="block">Jouez ensemble.</span>
          </h1>
          <p class="text-muted-foreground max-w-prose text-lg text-pretty">
            Une voix, un batteur, un producteur près de chez vous : découvrez leurs morceaux, puis
            écrivez-leur. ListenIn met les musiciens en relation par ce qu’ils jouent.
          </p>
        </div>
        <div class="flex flex-wrap gap-3">
          <a hlmBtn size="lg" routerLink="/inscription">Créer un compte</a>
          <a hlmBtn size="lg" variant="outline" class="bg-background/70" routerLink="/connexion">
            Se connecter
          </a>
        </div>
        <ul class="grid gap-4 sm:grid-cols-3" aria-label="Ce que propose ListenIn">
          @for (point of points; track point.title) {
            <li class="flex gap-3">
              <span
                class="bg-accent text-accent-foreground flex size-9 shrink-0 items-center justify-center rounded-lg"
                aria-hidden="true"
              >
                <ng-icon [name]="point.icon" class="text-lg" />
              </span>
              <span class="flex flex-col">
                <span class="text-sm font-semibold">{{ point.title }}</span>
                <span class="text-muted-foreground text-sm">{{ point.text }}</span>
              </span>
            </li>
          }
        </ul>
      </div>

      <!-- Illustration : des musiciens fictifs. Décorative : le texte à gauche dit tout. -->
      <div class="relative mx-auto w-full max-w-xl" aria-hidden="true">
        <div class="flex flex-col items-center gap-4">
          @for (row of rows; track $index; let r = $index) {
            <div
              class="flex justify-center gap-4"
              [class.max-sm:hidden]="r > 0"
              [class.lg:-translate-x-10]="r === 2"
            >
              @for (musician of row; track musician.name) {
                <div
                  class="bg-card/95 ring-foreground/5 flex w-64 flex-col gap-3 rounded-2xl p-3.5 shadow-lg ring-1 backdrop-blur motion-safe:transition-transform motion-safe:duration-500 motion-safe:hover:-translate-y-2"
                >
                  <div class="flex items-center gap-3">
                    <span
                      class="font-display flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                      [class]="musician.tone"
                      >{{ musician.initials }}</span
                    >
                    <span class="flex min-w-0 flex-col gap-0.5">
                      <span class="truncate text-sm font-semibold">{{ musician.name }}</span>
                      <span class="text-muted-foreground flex items-center gap-1.5 text-xs">
                        {{ musician.instrument }}
                        <span aria-hidden="true">·</span>
                        <ng-icon name="lucideMapPin" class="text-[0.7rem]" />{{ musician.city }}
                      </span>
                    </span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span
                      class="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full"
                    >
                      <ng-icon name="lucidePlay" class="text-xs" />
                    </span>
                    <span class="flex h-6 flex-1 items-center gap-[3px]">
                      @for (bar of musician.bars; track $index) {
                        <span
                          class="bg-foreground/25 w-[3px] rounded-full"
                          [style.height.px]="bar"
                        ></span>
                      }
                    </span>
                    <span class="text-muted-foreground text-xs tabular-nums">{{
                      musician.duration
                    }}</span>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </main>

    <footer class="text-muted-foreground mx-auto w-full max-w-6xl px-6 pb-6 text-xs">
      Les musiciens montrés sur cette page sont des exemples fictifs.
    </footer>
  `,
})
export class HomePage {
  protected readonly rows = ROWS;
  protected readonly points = [
    {
      icon: 'lucideHeadphones',
      title: 'Écoutez avant d’écrire',
      text: 'Chaque profil a ses morceaux.',
    },
    {
      icon: 'lucideSearch',
      title: 'Cherchez par instrument',
      text: 'Par genre et par ville aussi.',
    },
    {
      icon: 'lucideLockKeyhole',
      title: 'Vos morceaux, vos règles',
      text: 'Privés tant que vous le voulez.',
    },
  ];
}
