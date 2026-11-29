import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';
import { LiveEvents } from '../../core/live/live-events';
import { CONVERSATION, FakeLiveEvents, MESSAGE } from './messages.testing';
import MessagesPage from './messages-page';

describe('Messages (story 16)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let live: FakeLiveEvents;

  beforeEach(async () => {
    live = new FakeLiveEvents();
    // Message Scroller : jsdom n'a ni ResizeObserver ni scrollTo.
    globalThis.ResizeObserver ??= class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;
    Element.prototype.scrollTo ??= () => undefined;
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LiveEvents, useValue: live },
        provideRouter([
          {
            path: 'messages',
            component: MessagesPage,
            children: [
              { path: '', loadComponent: () => import('./no-conversation') },
              { path: ':id', loadComponent: () => import('./conversation-view') },
            ],
          },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      harness.detectChanges();
    }
  }

  const root = () => harness.routeNativeElement!.ownerDocument.body;
  const page = () => harness.fixture.nativeElement as HTMLElement;
  const answerList = (box: string, items: unknown[], unread = { inbox: 0, requests: 0 }) => {
    http
      .expectOne((r) => r.url === '/api/conversations' && r.params.get('box') === box)
      .flush({
        items,
        nextCursor: null,
      });
    for (const req of http.match('/api/conversations/unread')) req.flush(unread);
  };
  const openConversation = (conversation = CONVERSATION(), messages = [MESSAGE(2), MESSAGE(1)]) => {
    http.expectOne(`/api/conversations/${conversation.id}`).flush(conversation);
    http
      .expectOne((r) => r.url === `/api/conversations/${conversation.id}/messages`)
      .flush({ items: messages, nextCursor: null });
  };

  it('la réception : une ligne par conversation, non lue en gras, vers la conversation', async () => {
    await harness.navigateByUrl('/messages');
    await settle();
    answerList('inbox', [CONVERSATION({ unread: true })], { inbox: 1, requests: 0 });
    await settle();

    const row = page().querySelector<HTMLAnchorElement>('ul a')!;
    expect(row.textContent).toContain('Ada Lovelace');
    expect(row.textContent).toContain('On joue samedi ?');
    expect(row.textContent).toContain('non lue');
    expect(row.getAttribute('href')).toBe(`/messages/${CONVERSATION().id}`);
    expect(page().textContent).toContain('Choisissez une conversation');
    const result = await axe.run(page(), { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('les demandes : lues dans l’adresse, avec un lien vers les demandes ignorées', async () => {
    await harness.navigateByUrl('/messages?boite=demandes');
    await settle();
    answerList('requests', []);
    await settle();

    expect(page().textContent).toContain('Aucune demande en attente');
    expect(page().querySelector('a[href="/messages?boite=ignorees"]')).not.toBeNull();
  });

  it('une conversation : les messages dans l’ordre de lecture, dans un journal annoncé (role log)', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', [CONVERSATION()]);
    openConversation(CONVERSATION(), [MESSAGE(2, { fromMe: true }), MESSAGE(1)]);
    await settle();

    const log = page().querySelector('[role="log"]')!;
    expect(log).not.toBeNull();
    expect(
      Array.from(log.querySelectorAll('[data-slot="bubble-content"]')).map((b) =>
        b.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Ada Lovelace : Message 1', 'Vous : Message 2']);
    expect(page().querySelector('[role="region"]')!.getAttribute('aria-label')).toBe(
      'Messages avec Ada Lovelace',
    );
  });

  it('non lue à l’ouverture : marquée comme lue', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', [CONVERSATION({ unread: true })]);
    openConversation(CONVERSATION({ unread: true }));
    await settle();

    http
      .expectOne(`/api/conversations/${CONVERSATION().id}/read`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    for (const req of http.match('/api/conversations/unread')) req.flush({ inbox: 0, requests: 0 });
  });

  it('écrire : Entrée envoie, le message s’ajoute ; Maj+Entrée ne l’envoie pas', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', [CONVERSATION()]);
    openConversation();
    await settle();
    const input = page().querySelector('textarea')!;
    input.value = '  Samedi 15 h ?  ';
    input.dispatchEvent(new Event('input'));
    await settle();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    http.expectNone((r) => r.method === 'POST');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/messages'));
    expect(req.request.body).toEqual({ body: 'Samedi 15 h ?' });
    req.flush(MESSAGE(3, { fromMe: true, body: 'Samedi 15 h ?' }));
    await settle();

    expect(page().querySelector('[role="log"]')!.textContent).toContain('Samedi 15 h ?');
    expect(input.value).toBe('');
  });

  it('429 : message clair, le texte est gardé', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', [CONVERSATION()]);
    openConversation();
    await settle();
    const input = page().querySelector('textarea')!;
    input.value = 'Encore';
    input.dispatchEvent(new Event('input'));
    await settle();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    http
      .expectOne((r) => r.method === 'POST')
      .flush(
        { error: { code: 'TooManyRequests', message: 'x' } },
        { status: 429, statusText: 'Too Many' },
      );
    await settle();

    expect(page().querySelector('[role="alert"]')!.textContent).toContain(
      'réessayez dans une minute',
    );
    expect(input.value).toBe('Encore');
  });

  it('en direct : un message reçu s’ajoute à la conversation ouverte et la marque comme lue', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', [CONVERSATION()]);
    openConversation();
    await settle();

    live.emit('message', { message: MESSAGE(9, { body: 'Je confirme !' }) });
    await settle();

    expect(page().querySelector('[role="log"]')!.textContent).toContain('Je confirme !');
    http
      .expectOne(`/api/conversations/${CONVERSATION().id}/read`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    // La liste se relit aussi, et le badge.
    for (const req of http.match((r) => r.url === '/api/conversations'))
      req.flush({ items: [CONVERSATION()], nextCursor: null });
    for (const req of http.match('/api/conversations/unread')) req.flush({ inbox: 0, requests: 0 });
  });

  it('demande reçue : accepter d’abord ; pas de zone d’écriture avant', async () => {
    const request = CONVERSATION({ status: 'request' });
    await harness.navigateByUrl(`/messages/${request.id}`);
    await settle();
    answerList('inbox', []);
    openConversation(request, [MESSAGE(1)]);
    await settle();

    expect(page().querySelector('textarea')).toBeNull();
    expect(page().textContent).toContain('Acceptez pour lui répondre');
    Array.from(page().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Accepter')!
      .click();
    http
      .expectOne(`/api/conversations/${request.id}/accept`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    http.expectOne(`/api/conversations/${request.id}`).flush(CONVERSATION());
    await settle();
    for (const req of http.match('/api/conversations/unread')) req.flush({ inbox: 0, requests: 0 });
    await settle();

    expect(page().querySelector('textarea')).not.toBeNull();
  });

  it('ignorer : retour aux demandes', async () => {
    const request = CONVERSATION({ status: 'request' });
    await harness.navigateByUrl(`/messages/${request.id}`);
    await settle();
    answerList('inbox', []);
    openConversation(request, [MESSAGE(1)]);
    await settle();

    Array.from(page().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Ignorer')!
      .click();
    http
      .expectOne(`/api/conversations/${request.id}/ignore`)
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    for (const req of http.match('/api/conversations/unread')) req.flush({ inbox: 0, requests: 0 });
    await settle();

    expect(TestBed.inject(Router).url).toBe('/messages?boite=demandes');
    for (const req of http.match((r) => r.url === '/api/conversations'))
      req.flush({ items: [], nextCursor: null });
  });

  it('demande envoyée : on attend la réponse, sans zone d’écriture', async () => {
    const sent = CONVERSATION({ status: 'request', initiatedByMe: true });
    await harness.navigateByUrl(`/messages/${sent.id}`);
    await settle();
    answerList('inbox', [sent]);
    openConversation(sent, [MESSAGE(1, { fromMe: true })]);
    await settle();

    expect(page().querySelector('textarea')).toBeNull();
    expect(page().textContent).toContain('Demande envoyée');
    expect(root()).toBeTruthy();
  });

  it('conversation inconnue : « introuvable »', async () => {
    await harness.navigateByUrl(`/messages/${CONVERSATION().id}`);
    await settle();
    answerList('inbox', []);
    http
      .expectOne(`/api/conversations/${CONVERSATION().id}`)
      .flush(null, { status: 404, statusText: 'Not Found' });
    http.expectOne((r) => r.url.endsWith('/messages')).flush({ items: [], nextCursor: null });
    await settle();

    expect(page().textContent).toContain('Conversation introuvable');
  });
});
