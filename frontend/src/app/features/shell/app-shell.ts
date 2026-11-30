import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAudioLines,
  lucideBell,
  lucideCompass,
  lucideMessageCircle,
  lucideSearch,
} from '@ng-icons/lucide';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { SessionStore } from '../../core/session/session-store';
import { Logo } from '../../shared/brand/logo';
import { initials } from '../../shared/initials';
import { NotificationList } from '../notifications/notification-list';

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
 * Notifications (ADR 0019) : sur ordinateur, une rubrique qui ouvre un panneau ; sur mobile, une
 * cloche en haut à droite, vers la page /notifications.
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
    HlmPopoverImports,
    HlmToasterImports,
    Logo,
    NotificationList,
  ],
  providers: [
    provideIcons({
      lucideAudioLines,
      lucideBell,
      lucideCompass,
      lucideMessageCircle,
      lucideSearch,
    }),
  ],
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
              <li>
                <hlm-popover align="end" sideOffset="4">
                  <button
                    hlmPopoverTrigger
                    type="button"
                    class="text-muted-foreground hover:text-foreground data-[state=open]:text-foreground focus-visible:ring-ring/50 relative flex h-14 min-w-20 flex-col items-center justify-center gap-0.5 rounded-md px-3 text-xs font-medium outline-none focus-visible:ring-3"
                    [attr.aria-label]="bellLabel()"
                  >
                    <ng-container [ngTemplateOutlet]="bell" />
                    <span aria-hidden="true">Notifications</span>
                  </button>
                  <hlm-popover-content *hlmPopoverPortal="let ctx" class="w-96 gap-0 p-0 pt-2">
                    <app-notification-list (navigated)="ctx.close()">
                      <h2 listTitle class="text-sm font-semibold">Notifications</h2>
                    </app-notification-list>
                  </hlm-popover-content>
                </hlm-popover>
              </li>
            </ul>
          </nav>

          <a
            routerLink="/notifications"
            routerLinkActive="is-active"
            ariaCurrentWhenActive="page"
            class="text-muted-foreground hover:text-foreground aria-[current=page]:text-primary focus-visible:ring-ring/50 ml-auto flex size-10 items-center justify-center rounded-full outline-none focus-visible:ring-3 md:hidden"
            [attr.aria-label]="bellLabel()"
          >
            <ng-container [ngTemplateOutlet]="bell" />
          </a>

          @if (session.currentMember(); as member) {
            <button
              type="button"
              class="group focus-visible:ring-ring/50 cursor-pointer rounded-full outline-none focus-visible:ring-3"
              [hlmDropdownMenuTrigger]="accountMenu"
              align="end"
              [attr.aria-label]="'Menu du compte de ' + member.name"
            >
              <!-- Survol, et menu ouvert : anneau sarcelle discret, fond de survol. -->
              <hlm-avatar
                class="group-hover:ring-primary/40 group-aria-expanded:ring-primary/60 ring-0 ring-transparent transition-shadow duration-150 group-hover:ring-2 group-aria-expanded:ring-2"
              >
                <span
                  hlmAvatarFallback
                  class="group-hover:bg-accent group-hover:text-accent-foreground group-aria-expanded:bg-accent group-aria-expanded:text-accent-foreground transition-colors duration-150"
                  >{{ memberInitials() }}</span
                >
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

    <!-- La cloche et son badge : le nombre de notifications non vues, comme celui de Messages. -->
    <ng-template #bell>
      <span class="relative">
        <ng-icon name="lucideBell" class="text-xl" aria-hidden="true" />
        @if (notifications.unseen() > 0) {
          <span
            class="bg-primary text-primary-foreground ring-background absolute -top-1.5 -right-2.5 min-w-4 rounded-full px-1 text-center text-[0.625rem] leading-4 font-semibold tabular-nums ring-2"
            aria-hidden="true"
            >{{ badge(notifications.unseen()) }}</span
          >
        }
      </span>
    </ng-template>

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
  protected readonly notifications = inject(NotificationStore);
  protected readonly bellLabel = computed(() => {
    const unseen = this.notifications.unseen();
    if (unseen === 0) {
      return 'Notifications';
    }
    return unseen === 1 ? 'Notifications, 1 non vue' : `Notifications, ${unseen} non vues`;
  });
  protected readonly unreadLabel = computed(() => {
    const total = this.unread.total();
    return total === 1 ? '1 conversation non lue' : `${total} conversations non lues`;
  });
  private readonly router = inject(Router);

  protected readonly memberInitials = computed(() =>
    initials(this.session.currentMember()?.name ?? ''),
  );

  /** Au-delà de 99, « 99+ » : le badge garde sa taille. */
  protected badge(count: number): string {
    return count > 99 ? '99+' : String(count);
  }

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/');
  }
}
