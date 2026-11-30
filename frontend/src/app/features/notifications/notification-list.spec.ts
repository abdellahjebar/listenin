import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import axe from 'axe-core';
import { UnreadStore } from '../../core/messaging/unread-store';
import { NotificationStore } from '../../core/notifications/notification-store';
import { NotificationList } from './notification-list';
import { FakeNotificationStore, NOTIFICATION } from './notifications.testing';

@Component({ template: '' })
class Blank {}

/** Laisse les réponses HTTP traverser les promesses, puis rafraîchit l'affichage. */
async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
}

const LIST_ALL = '/api/notifications?filter=all&limit=20';
const LIST_UNREAD = '/api/notifications?filter=unread&limit=20';

describe('NotificationList (mes notifications, story 18)', () => {
  let store: FakeNotificationStore;
  let http: HttpTestingController;

  beforeEach(async () => {
    store = new FakeNotificationStore();
    await TestBed.configureTestingModule({
      imports: [NotificationList],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'mes-pistes', component: Blank },
          { path: 'messages/:id', component: Blank },
        ]),
        { provide: NotificationStore, useValue: store },
        { provide: UnreadStore, useValue: { refresh: async () => undefined } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(items = [NOTIFICATION(1), NOTIFICATION(2, { read: true })], next = null) {
    const fixture = TestBed.createComponent(NotificationList);
    await settle(fixture);
    http.expectOne(LIST_ALL).flush({ items, nextCursor: next });
    await settle(fixture);
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  function button(root: HTMLElement, label: string): HTMLButtonElement {
    return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(label))!;
  }

  it('s’afficher marque tout vu (le badge se vide) ; une non lue porte un point et le dit', async () => {
    const { root } = await render();

    expect(store.markSeenCalls).toBe(1);
    const items = root.querySelectorAll('app-notification-item');
    expect(items).toHaveLength(2);
    expect(items[0]!.querySelector('a')!.textContent).toContain(
      'Ada Lovelace a aimé votre morceau « Nuit sur la Baie »',
    );
    expect(items[0]!.querySelector('.sr-only')!.textContent).toContain('non lue');
    expect(items[1]!.querySelector('.sr-only')).toBeNull();
    expect(items[0]!.querySelector('time')!.getAttribute('datetime')).toBe(
      '2026-11-30T10:00:00.000Z',
    );
  });

  it('« Non lues » filtre ; « Tout marquer comme lu » vide l’onglet', async () => {
    const { fixture, root } = await render();

    const unread = button(root, 'Non lues');
    unread.click();
    await settle(fixture);
    expect(unread.getAttribute('aria-pressed')).toBe('true');
    http.expectOne(LIST_UNREAD).flush({ items: [NOTIFICATION(1)], nextCursor: null });
    await settle(fixture);
    expect(root.querySelectorAll('app-notification-item')).toHaveLength(1);

    button(root, 'Tout marquer comme lu').click();
    await settle(fixture);
    http.expectOne('/api/notifications/read-all').flush(null, { status: 204, statusText: '' });
    await settle(fixture);
    expect(root.querySelectorAll('app-notification-item')).toHaveLength(0);
    expect(root.textContent).toContain('Tout est lu');
    expect(button(root, 'Tout marquer comme lu').disabled).toBe(true);
  });

  it('un clic marque lue et mène à la piste ; le panneau est prévenu', async () => {
    const { fixture, root } = await render();
    let navigated = 0;
    fixture.componentInstance.navigated.subscribe(() => navigated++);

    const link = root.querySelector<HTMLAnchorElement>('app-notification-item a')!;
    expect(link.getAttribute('href')).toBe(`/mes-pistes?piste=${'t'.repeat(24)}`);
    link.click();
    await settle(fixture);
    http.expectOne(`/api/notifications/${NOTIFICATION(1).id}/read`).flush(null, {
      status: 204,
      statusText: '',
    });
    await settle(fixture);

    expect(navigated).toBe(1);
    expect(TestBed.inject(Router).url).toBe(`/mes-pistes?piste=${'t'.repeat(24)}`);
    expect(root.querySelector('app-notification-item .sr-only')).toBeNull();
  });

  it('une demande de message : son extrait encadré, Accepter la retire de la liste', async () => {
    const request = NOTIFICATION(3, {
      type: 'message_request',
      target: { type: 'conversation', id: 'c'.repeat(24) },
      targetTitle: null,
      excerpt: 'On joue samedi ?',
    });
    const { fixture, root } = await render([request]);

    expect(root.textContent).toContain('Ada Lovelace vous a envoyé une demande de message');
    expect(root.querySelector('app-notification-item p')!.textContent?.trim()).toBe(
      'On joue samedi ?',
    );
    button(root, 'Accepter').click();
    await settle(fixture);
    http
      .expectOne(`/api/conversations/${'c'.repeat(24)}/accept`)
      .flush(null, { status: 204, statusText: '' });
    await settle(fixture);

    expect(root.querySelectorAll('app-notification-item')).toHaveLength(0);
  });

  it('la suite au bas de la liste, et une nouvelle notification relit la liste', async () => {
    const { fixture, root } = await render([NOTIFICATION(1)], 'curseur' as never);

    button(root, 'Notifications plus anciennes').click();
    await settle(fixture);
    http
      .expectOne('/api/notifications?filter=all&limit=20&before=curseur')
      .flush({ items: [NOTIFICATION(2)], nextCursor: null });
    await settle(fixture);
    expect(root.querySelectorAll('app-notification-item')).toHaveLength(2);

    store.version.set(1);
    await settle(fixture);
    http.expectOne(LIST_ALL).flush({ items: [NOTIFICATION(9)], nextCursor: null });
    await settle(fixture);
    expect(root.querySelectorAll('app-notification-item')).toHaveLength(1);
    expect(store.markSeenCalls).toBe(2);
  });

  it('ACC-1 : aucune violation axe', async () => {
    const { root } = await render();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
