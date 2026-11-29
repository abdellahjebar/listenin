import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAudioLines,
  lucideCompass,
  lucideMessageCircle,
  lucideSearch,
} from '@ng-icons/lucide';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { UnreadStore } from '../../core/messaging/unread-store';
import { SessionStore } from '../../core/session/session-store';
import { Logo } from '../../shared/brand/logo';
import { initials } from '../../shared/initials';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  /** Le badge des conversations non lues. */
  unread?: boolean;
}

/** Les rubriques sur ordinateur ; le logo ramène à Découvrir. */
const DESKTOP_ITEMS: NavItem[] = [
  { path: '/recherche', label: 'Rechercher', icon: 'lucideSearch' },
  { path: '/messages', label: 'Messages', icon: 'lucideMessageCircle', unread: true },
  { path: '/mes-pistes', label: 'Mes pistes', icon: 'lucideAudioLines' },
];

/** Les onglets sur mobile, sous le pouce : Découvrir y garde sa place. */
const MOBILE_ITEMS: NavItem[] = [
  { path: '/decouvrir', label: 'Découvrir', icon: 'lucideCompass' },
  { path: '/recherche', label: 'Rechercher', icon: 'lucideSearch' },
  { path: '/messages', label: 'Messages', icon: 'lucideMessageCircle', unread: true },
  { path: '/mes-pistes', label: 'Mes pistes', icon: 'lucideAudioLines' },
];

/**
 * Coquille de l'application connectée. Sur ordinateur, une barre fixée en haut : le logo (vers
 * Découvrir), les rubriques au centre (icône et libellé toujours visibles, Nielsen Norman), le
 * compte à droite. Sur mobile, le logo et le compte en haut, les rubriques en onglets en bas.
 * Lien d'évitement vers le contenu (WCAG 2.4.1) ; le focus n'est jamais caché sous les barres
 * (scroll-padding, WCAG 2.4.11).
 */
@Component({
  selector: 'app-shell',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NgIcon,
    NgTemplateOutlet,
    HlmAvatarImports,
    HlmDropdownMenuImports,
    HlmToasterImports,
    Logo,
  ],
  providers: [provideIcons({ lucideAudioLines, lucideCompass, lucideMessageCircle, lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      href="#contenu"
      class="bg-background focus-visible:ring-ring/50 sr-only z-50 rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:ring-3"
      >Aller au contenu</a
    >
    <div class="flex min-h-svh flex-col">
      <header class="bg-background/85 sticky top-0 z-40 border-b backdrop-blur">
        <div class="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
          <a
            routerLink="/decouvrir"
            class="font-display flex shrink-0 items-center gap-2 text-lg font-bold"
            aria-label="ListenIn, Découvrir"
          >
            <app-logo class="h-7" />
            <span class="hidden sm:inline" aria-hidden="true">ListenIn</span>
          </a>

          <nav aria-label="Navigation principale" class="hidden flex-1 justify-center md:flex">
            <ul class="flex items-stretch gap-1">
              @for (item of desktopItems; track item.path) {
                <li>
                  <ng-container
                    [ngTemplateOutlet]="navLink"
                    [ngTemplateOutletContext]="{ $implicit: item, desktop: true }"
                  />
                </li>
              }
            </ul>
          </nav>

          @if (session.currentMember(); as member) {
            <button
              type="button"
              class="focus-visible:ring-ring/50 ml-auto rounded-full outline-none focus-visible:ring-3 md:ml-0"
              [hlmDropdownMenuTrigger]="accountMenu"
              align="end"
              [attr.aria-label]="'Menu du compte de ' + member.name"
            >
              <hlm-avatar>
                <span hlmAvatarFallback>{{ memberInitials() }}</span>
              </hlm-avatar>
            </button>

            <ng-template #accountMenu>
              <hlm-dropdown-menu class="min-w-56">
                <hlm-dropdown-menu-label>
                  <span class="block font-medium">{{ member.name }}</span>
                  <span class="text-muted-foreground block text-xs font-normal">
                    {{ member.email }}
                  </span>
                </hlm-dropdown-menu-label>
                <hlm-dropdown-menu-separator />
                <a hlmDropdownMenuItem routerLink="/profil">Mon profil</a>
                <a hlmDropdownMenuItem routerLink="/profil" [queryParams]="{ modifier: 1 }">
                  Modifier mon profil
                </a>
                <hlm-dropdown-menu-separator />
                <button hlmDropdownMenuItem type="button" (click)="signOut()">
                  Se déconnecter
                </button>
              </hlm-dropdown-menu>
            </ng-template>
          }
        </div>
      </header>

      <main
        id="contenu"
        tabindex="-1"
        class="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none md:pb-8"
      >
        <router-outlet />
      </main>

      <nav
        aria-label="Navigation"
        class="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul class="grid h-16 grid-cols-4">
          @for (item of mobileItems; track item.path) {
            <li class="flex">
              <ng-container
                [ngTemplateOutlet]="navLink"
                [ngTemplateOutletContext]="{ $implicit: item, desktop: false }"
              />
            </li>
          }
        </ul>
      </nav>
      <hlm-toaster />
    </div>

    <!-- Une rubrique : icône au-dessus du libellé ; active en sarcelle, avec un trait (sur
         ordinateur) ou une pastille (sur mobile) : jamais la couleur seule (aria-current). -->
    <ng-template #navLink let-item let-desktop="desktop">
      <a
        class="group text-muted-foreground hover:text-foreground aria-[current=page]:text-primary focus-visible:ring-ring/50 relative flex min-w-20 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-3"
        [class.h-14]="desktop"
        [routerLink]="item.path"
        routerLinkActive="is-active"
        ariaCurrentWhenActive="page"
      >
        <span class="relative">
          <ng-icon [name]="item.icon" class="text-xl" aria-hidden="true" />
          @if (item.unread && unread.total() > 0) {
            <span
              class="bg-primary text-primary-foreground ring-background absolute -top-1.5 -right-2.5 min-w-4 rounded-full px-1 text-center text-[0.625rem] leading-4 font-semibold tabular-nums ring-2"
              aria-hidden="true"
              >{{ unread.total() }}</span
            >
          }
        </span>
        <span>{{ item.label }}</span>
        @if (item.unread && unread.total() > 0) {
          <span class="sr-only">, {{ unreadLabel() }}</span>
        }
        @if (desktop) {
          <span
            class="bg-primary absolute inset-x-3 bottom-0 hidden h-0.5 rounded-full group-aria-[current=page]:block"
            aria-hidden="true"
          ></span>
        }
      </a>
    </ng-template>
  `,
})
export class AppShell {
  protected readonly desktopItems = DESKTOP_ITEMS;
  protected readonly mobileItems = MOBILE_ITEMS;
  protected readonly session = inject(SessionStore);
  protected readonly unread = inject(UnreadStore);
  protected readonly unreadLabel = computed(() => {
    const total = this.unread.total();
    return total === 1 ? '1 conversation non lue' : `${total} conversations non lues`;
  });
  private readonly router = inject(Router);

  protected readonly memberInitials = computed(() =>
    initials(this.session.currentMember()?.name ?? ''),
  );

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/');
  }
}
