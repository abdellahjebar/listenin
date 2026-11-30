import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideLink, lucideMail, lucideMapPin } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmSeparatorImports } from '@spartan-ng/helm/separator';
import { type Profile, ProfilesApi, type ProfileStats } from '../../core/api/profiles-api';
import { GENRE_LABELS, INSTRUMENT_LABELS } from '../../core/catalog/catalog';
import { ProfileBanner } from './profile-banner';
import { MemberAvatar } from '../../shared/member-avatar';

/**
 * Fiche d'un profil, pour « Mon profil » et le profil d'un musicien (#67, #137). Organisation
 * inspirée du bloc User Profile 9 de shadcnblocks (non libre : aucun code repris), refaite avec
 * Spartan : bandeau, avatar qui le chevauche, actions (projetées par la page), nom, instruments,
 * présentation, ville, date d'arrivée et contact, chiffres, instruments et genres.
 */
@Component({
  selector: 'app-profile-card',
  imports: [
    MemberAvatar,
    NgIcon,
    HlmBadgeImports,
    HlmCardImports,
    HlmSeparatorImports,
    ProfileBanner,
  ],
  providers: [provideIcons({ lucideCalendar, lucideLink, lucideMail, lucideMapPin })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article hlmCard class="gap-0 py-0" aria-labelledby="profile-name">
      <app-profile-banner class="h-28 sm:h-40" [seed]="profile().memberId" />
      <div class="flex flex-col gap-5 px-5 pb-6 sm:px-8">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="relative -mt-12 sm:-mt-16">
            <app-member-avatar
              class="ring-card size-24 ring-4 sm:size-32"
              fallbackClass="font-display text-3xl font-bold sm:text-4xl"
              [photoSize]="256"
              [memberId]="profile().memberId"
              [name]="profile().name"
              [photoVersion]="profile().photoVersion"
            />
            <ng-content select="[avatarAction]" />
          </div>
          <div class="flex items-center gap-2 pt-3">
            <ng-content select="[profileActions]" />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <!-- prettier-ignore -->
          <h1 id="profile-name" class="font-display text-2xl font-bold sm:text-3xl">{{ profile().name }}</h1>
          @if (mainInstruments()) {
            <p class="text-muted-foreground">{{ mainInstruments() }}</p>
          }
        </div>

        @if (profile().bio) {
          <p class="max-w-prose text-base leading-relaxed whitespace-pre-line">
            {{ profile().bio }}
          </p>
        }

        <ul class="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          @if (profile().city) {
            <li class="flex items-center gap-1.5">
              <ng-icon name="lucideMapPin" aria-hidden="true" />
              {{ profile().city }}
            </li>
          }
          @if (joined(); as joined) {
            <li class="flex items-center gap-1.5">
              <ng-icon name="lucideCalendar" aria-hidden="true" />
              Membre depuis {{ joined }}
            </li>
          }
          @if (contactLink(); as link) {
            <li>
              <a
                class="hover:text-foreground focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3"
                [href]="link.href"
                [attr.target]="link.external ? '_blank' : null"
                [attr.rel]="link.external ? 'noopener noreferrer' : null"
              >
                <ng-icon [name]="link.external ? 'lucideLink' : 'lucideMail'" aria-hidden="true" />
                <span class="sr-only">Contact : </span>{{ link.text }}
              </a>
            </li>
          }
        </ul>

        <div hlmSeparator></div>

        <ul class="flex flex-wrap gap-x-8 gap-y-2 text-sm" aria-label="Chiffres">
          @for (stat of statItems(); track stat.label) {
            <li class="text-muted-foreground">
              <span class="text-foreground text-base font-semibold tabular-nums">{{
                stat.value
              }}</span>
              {{ stat.label }}
            </li>
          }
        </ul>

        @if (instruments().length > 0 || genres().length > 0) {
          <div hlmSeparator></div>
          <div class="flex flex-col gap-4 sm:flex-row sm:gap-10">
            @if (instruments().length > 0) {
              <section aria-labelledby="profile-instruments" class="flex flex-col gap-2">
                <h2 id="profile-instruments" class="text-sm font-semibold">Instruments</h2>
                <ul class="flex flex-wrap gap-1.5">
                  @for (label of instruments(); track label) {
                    <li>
                      <span hlmBadge variant="secondary">{{ label }}</span>
                    </li>
                  }
                </ul>
              </section>
            }
            @if (genres().length > 0) {
              <section aria-labelledby="profile-genres" class="flex flex-col gap-2">
                <h2 id="profile-genres" class="text-sm font-semibold">Genres</h2>
                <ul class="flex flex-wrap gap-1.5">
                  @for (label of genres(); track label) {
                    <li>
                      <span hlmBadge variant="outline">{{ label }}</span>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
        }
      </div>
    </article>
  `,
})
export class ProfileCard {
  private readonly api = inject(ProfilesApi);
  private readonly stats = signal<ProfileStats | null>(null);

  readonly profile = input.required<Profile>();

  protected readonly instruments = computed(() =>
    this.profile().instruments.map((code) => INSTRUMENT_LABELS[code]),
  );
  protected readonly genres = computed(() =>
    this.profile().genres.map((code) => GENRE_LABELS[code]),
  );
  /** Un lien https s'ouvre dans un nouvel onglet ; une adresse devient un lien mailto. */
  protected readonly contactLink = computed(() => {
    const contact = this.profile().contact;
    if (!contact) {
      return null;
    }
    return contact.startsWith('https://')
      ? { href: contact, text: contact.replace(/^https:\/\//, ''), external: true }
      : { href: `mailto:${contact}`, text: contact, external: false };
  });

  /** Les deux premiers instruments, en sous-titre : « Guitare électrique · Basse ». */
  protected readonly mainInstruments = computed(() => this.instruments().slice(0, 2).join(' · '));

  /** « novembre 2026 ». */
  protected readonly joined = computed(() => {
    const date = new Date(this.profile().joinedAt);
    return Number.isNaN(date.getTime())
      ? null
      : new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(date);
  });

  /** Morceaux, publications, j'aime reçus ; un tiret tant qu'ils ne sont pas chargés. */
  protected readonly statItems = computed(() => {
    const stats = this.stats();
    const count = (value: number | undefined, one: string, many: string) => ({
      value: value === undefined ? '–' : new Intl.NumberFormat('fr-FR').format(value),
      label: value === 1 ? one : many,
    });
    return [
      count(stats?.tracks, 'morceau', 'morceaux'),
      count(stats?.posts, 'publication', 'publications'),
      count(stats?.likesReceived, 'j’aime reçu', 'j’aime reçus'),
    ];
  });

  constructor() {
    effect(() => {
      const memberId = this.profile().memberId;
      untracked(() => void this.loadStats(memberId));
    });
  }

  private async loadStats(memberId: string): Promise<void> {
    this.stats.set(null);
    try {
      const stats = await this.api.stats(memberId);
      if (memberId === this.profile().memberId) {
        this.stats.set(stats);
      }
    } catch {
      // Les chiffres restent en tiret : la fiche reste utile sans eux.
    }
  }
}
