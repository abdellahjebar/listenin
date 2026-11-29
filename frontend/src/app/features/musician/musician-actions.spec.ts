import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import axe from 'axe-core';
import { CONVERSATION, MESSAGE } from '../messages/messages.testing';
import { MusicianActions } from './musician-actions';

@Component({ template: '' })
class Blank {}

const ADA = '76543210fedcba9876543210';

describe('MusicianActions (« Écrire » et bloquer, story 16)', () => {
  let fixture: ComponentFixture<MusicianActions>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function settle(): Promise<void> {
    for (let i = 0; i < 2; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  }

  async function render(blocked: string[] = []): Promise<void> {
    fixture = TestBed.createComponent(MusicianActions);
    fixture.componentRef.setInput('memberId', ADA);
    fixture.componentRef.setInput('name', 'Ada Lovelace');
    root = fixture.nativeElement as HTMLElement;
    await settle();
    http
      .expectOne('/api/blocks')
      .flush({ items: blocked.map((memberId) => ({ memberId, name: 'Ada Lovelace' })) });
    await settle();
  }

  const button = (text: string, scope: ParentNode = root) =>
    Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === text,
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MusicianActions],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'messages/:id', component: Blank }]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('« Écrire » et un menu nommé ; aucune violation axe', async () => {
    await render();

    expect(button('Écrire')).toBeDefined();
    expect(root.querySelector('[aria-label="Plus d’actions pour Ada Lovelace"]')).not.toBeNull();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('conversation existante : « Écrire » l’ouvre', async () => {
    await render();

    button('Écrire').click();
    http.expectOne(`/api/profiles/${ADA}/conversation`).flush(CONVERSATION());
    await settle();

    expect(TestBed.inject(Router).url).toBe(`/messages/${CONVERSATION().id}`);
  });

  it('aucune conversation : un premier message, envoyé comme demande, puis la conversation', async () => {
    await render();

    button('Écrire').click();
    http
      .expectOne(`/api/profiles/${ADA}/conversation`)
      .flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
    const dialog = document.body.querySelector('hlm-dialog-content')!;
    expect(dialog.textContent).toContain('Écrire à Ada Lovelace');
    const textarea = dialog.querySelector('textarea')!;
    textarea.value = ' Bonjour, on joue ensemble ? ';
    textarea.dispatchEvent(new Event('input'));
    await settle();

    button('Envoyer', dialog).click();
    const req = http.expectOne('/api/conversations');
    expect(req.request.body).toEqual({ memberId: ADA, body: 'Bonjour, on joue ensemble ?' });
    req.flush({
      conversation: CONVERSATION({ status: 'request', initiatedByMe: true }),
      message: MESSAGE(1, { fromMe: true }),
    });
    await settle();

    expect(TestBed.inject(Router).url).toBe(`/messages/${CONVERSATION().id}`);
  });

  it('bloquer : confirmation, puis « Débloquer » remplace « Écrire »', async () => {
    await render();

    root
      .querySelector<HTMLButtonElement>('[aria-label="Plus d’actions pour Ada Lovelace"]')!
      .click();
    await settle();
    button('Bloquer Ada Lovelace', document.body).click();
    await settle();
    button('Bloquer', document.body.querySelector('hlm-alert-dialog-content')!).click();
    const req = http.expectOne(`/api/blocks/${ADA}`);
    expect(req.request.method).toBe('PUT');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(root.textContent).toContain('Vous avez bloqué Ada Lovelace');
    expect(button('Débloquer')).toBeDefined();
  });

  it('déjà bloqué : « Débloquer », qui rend « Écrire »', async () => {
    await render([ADA]);

    button('Débloquer').click();
    const req = http.expectOne(`/api/blocks/${ADA}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(button('Écrire')).toBeDefined();
  });
});
