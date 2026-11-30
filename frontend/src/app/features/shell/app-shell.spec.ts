import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import axe from 'axe-core';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { SessionStore } from '../../core/session/session-store';
import { AppShell } from './app-shell';

@Component({ template: '' })
class Blank {}

/** Le badge des messages, sans flux ni API (jsdom n'a pas d'EventSource). */
const counts = signal({ inbox: 0, requests: 0 });
const FAKE_UNREAD = { counts, total: computed(() => counts().inbox + counts().requests) };

/** Le badge des notifications, sans flux ni API. */
const unseen = signal(0);
const FAKE_NOTIFICATIONS = {
  unseen,
  version: signal(0),
  markSeen: async () => unseen.set(0),
};

const MEMBER = {
  id: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  photoVersion: null,
};

describe('AppShell (coquille de l’application connectée)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UnreadStore, useValue: FAKE_UNREAD },
        { provide: NotificationStore, useValue: FAKE_NOTIFICATIONS },
        provideRouter([
          { path: '', component: Blank },
          { path: 'decouvrir', component: Blank },
        ]),
      ],
    }).compileComponents();
    TestBed.inject(SessionStore).signedIn(MEMBER);
  });

  async function render() {
    const fixture = TestBed.createComponent(AppShell);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  function menuButton(root: HTMLElement): HTMLButtonElement {
    return root.querySelector<HTMLButtonElement>('button[aria-label^="Menu du compte"]')!;
  }

  it('barre du haut : le logo vers Découvrir, les rubriques avec icône et libellé, l’avatar', async () => {
    const { root } = await render();

    const logo = root.querySelector('header a[href="/decouvrir"]')!;
    expect(logo.getAttribute('aria-label')).toBe('ListenIn, Découvrir');
    expect(logo.querySelector('app-logo svg')!.getAttribute('aria-hidden')).toBe('true');
    const desktop = root.querySelector('nav[aria-label="Navigation principale"]')!;
    expect(Array.from(desktop.querySelectorAll('a')).map((a) => a.textContent?.trim())).toEqual([
      'Rechercher',
      'Messages',
      'Mes pistes',
    ]);
    expect(desktop.querySelectorAll('a ng-icon')).toHaveLength(3);
    expect(menuButton(root).textContent?.trim()).toBe('AL');
    expect(menuButton(root).getAttribute('aria-label')).toBe('Menu du compte de Ada Lovelace');
  });

  it('le menu du compte montre le nom, l’adresse, puis déconnecte et ramène à l’accueil', async () => {
    const { fixture, root } = await render();
    menuButton(root).click();
    await fixture.whenStable();

    expect(menuButton(root).getAttribute('aria-expanded')).toBe('true');
    const menu = document.body.querySelector('hlm-dropdown-menu')!;
    expect(menu.textContent).toContain('Ada Lovelace');
    expect(menu.textContent).toContain('ada@example.com');

    const signOut = Array.from(menu.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Se déconnecter'),
    )!;
    signOut.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/sessions/current')
      .flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));

    expect(TestBed.inject(SessionStore).isSignedIn()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('l’avatar réagit au survol et reste marqué tant que le menu est ouvert', async () => {
    const { root } = await render();
    const button = menuButton(root);
    const avatar = button.querySelector('app-member-avatar')!;

    expect(button.classList).toContain('group');
    expect(button.classList).toContain('cursor-pointer');
    expect(avatar.className).toContain('group-hover:ring-2');
    expect(avatar.className).toContain('group-aria-expanded:ring-2');
  });

  it('mobile : quatre onglets en bas, Découvrir compris ; un lien vers le contenu', async () => {
    const { root } = await render();

    const tabs = root.querySelector('nav[aria-label="Navigation"]')!;
    expect(Array.from(tabs.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual([
      '/decouvrir',
      '/recherche',
      '/messages',
      '/mes-pistes',
    ]);
    const skip = root.querySelector<HTMLAnchorElement>('a[href="#contenu"]')!;
    expect(skip.textContent?.trim()).toBe('Aller au contenu');
    expect(root.querySelector('main')!.id).toBe('contenu');
  });

  it('le menu du compte mène à « Mon profil » et à sa modification (Mes pistes est dans la barre)', async () => {
    const { fixture, root } = await render();
    menuButton(root).click();
    await fixture.whenStable();

    const links = Array.from(
      document.body.querySelectorAll<HTMLAnchorElement>('hlm-dropdown-menu a'),
    ).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Mon profil', '/profil'],
      ['Modifier mon profil', '/profil?modifier=1'],
    ]);
  });

  it('« Messages » : badge des conversations non lues, annoncé en clair (story 16)', async () => {
    counts.set({ inbox: 2, requests: 1 });
    const { root } = await render();

    const link = root.querySelector<HTMLAnchorElement>('a[href="/messages"]')!;
    expect(link.textContent).toContain('3');
    expect(link.querySelector('.sr-only')!.textContent).toContain('3 conversations non lues');
    counts.set({ inbox: 0, requests: 0 });
  });

  it('« Notifications » : une rubrique qui ouvre le panneau, badge des non vues annoncé (story 18)', async () => {
    unseen.set(3);
    const { fixture, root } = await render();

    const bell = root.querySelector<HTMLButtonElement>(
      'nav[aria-label="Navigation principale"] button',
    )!;
    expect(bell.textContent).toContain('Notifications');
    expect(bell.textContent).toContain('3');
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 3 non vues');
    expect(bell.getAttribute('aria-haspopup')).toBe('dialog');
    expect(bell.getAttribute('aria-expanded')).toBe('false');

    bell.click();
    await fixture.whenStable();
    expect(bell.getAttribute('aria-expanded')).toBe('true');
    const panel = document.body.querySelector('hlm-popover-content')!;
    expect(panel.querySelector('h2')!.textContent).toBe('Notifications');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/notifications?filter=all&limit=20').flush({ items: [], nextCursor: null });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(unseen()).toBe(0);
    expect(bell.getAttribute('aria-label')).toBe('Notifications');
    expect(panel.textContent).toContain('Aucune notification');
  });

  it('mobile : la cloche en haut mène à la page des notifications', async () => {
    unseen.set(120);
    const { root } = await render();

    const bell = root.querySelector<HTMLAnchorElement>('header a[href="/notifications"]')!;
    expect(bell.getAttribute('aria-label')).toBe('Notifications, 120 non vues');
    expect(bell.textContent?.trim()).toBe('99+');
    unseen.set(0);
  });

  it('ACC-1 : aucune violation axe', async () => {
    const { root } = await render();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
