import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import type { Post } from '../../core/api/posts-api';
import { SessionStore } from '../../core/session/session-store';
import { PostCard } from './post-card';
import { AUTHOR, ME, POST } from './posts.testing';

describe('PostCard (une publication, story 17)', () => {
  let fixture: ComponentFixture<PostCard>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let deleted: string[];

  async function settle(): Promise<void> {
    for (let i = 0; i < 2; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  }

  async function render(post: Post, author = AUTHOR): Promise<void> {
    fixture = TestBed.createComponent(PostCard);
    fixture.componentRef.setInput('post', post);
    fixture.componentRef.setInput('musician', author);
    fixture.componentRef.setInput('position', 2);
    deleted = [];
    fixture.componentInstance.deleted.subscribe((id) => deleted.push(id));
    root = fixture.nativeElement as HTMLElement;
    await settle();
  }

  const button = (text: string, scope: ParentNode = root) =>
    Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === text,
    )!;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostCard],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).signedIn(ME);
  });

  afterEach(() => http.verify());

  it('article du fil : auteur vers son profil, texte, compteurs ; aucune violation axe', async () => {
    await render(POST());

    expect(root.getAttribute('role')).toBe('article');
    expect(root.getAttribute('aria-posinset')).toBe('2');
    expect(root.querySelector('h2 a')!.getAttribute('href')).toBe(`/musiciens/${AUTHOR.memberId}`);
    expect(root.textContent).toContain('Je cherche un batteur pour du jazz à Nice');
    expect(root.querySelector('app-like-button button')!.getAttribute('aria-label')).toBe(
      "J'aime « la publication de Max Roach », 2",
    );
    expect(root.querySelector('[aria-label^="Actions pour"]')).toBeNull();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('modifiée : la mention s’affiche', async () => {
    await render(POST({ editedAt: '2026-11-29T11:00:00.000Z' }));
    expect(root.querySelector('h2')!.textContent).toContain('modifiée');
  });

  it('J’aime et commentaires visent la publication', async () => {
    await render(POST());

    root.querySelector<HTMLButtonElement>('app-like-button button')!.click();
    http
      .expectOne(`/api/posts/${POST().id}/like`)
      .flush(null, { status: 204, statusText: 'No Content' });
    root.querySelector<HTMLButtonElement>('[aria-controls^="post-thread-"]')!.click();
    await settle();
    http
      .expectOne((r) => r.url === `/api/posts/${POST().id}/comments`)
      .flush({ items: [], nextCursor: null });
    await settle();

    expect(root.querySelector('app-comment-thread')).not.toBeNull();
  });

  it('son auteur la modifie sur place', async () => {
    await render(POST({ memberId: ME.id }), { memberId: ME.id, name: ME.name, photoVersion: null });

    root.querySelector<HTMLButtonElement>('[aria-label="Actions pour votre publication"]')!.click();
    await settle();
    button('Modifier', document.body).click();
    await settle();
    const textarea = root.querySelector('textarea')!;
    expect(textarea.value).toBe(POST().body);
    textarea.value = 'Batteur trouvé, merci !';
    textarea.dispatchEvent(new Event('input'));
    await settle();
    button('Enregistrer').click();
    const req = http.expectOne(`/api/posts/${POST().id}`);
    expect(req.request.body).toEqual({ body: 'Batteur trouvé, merci !' });
    req.flush(
      POST({
        memberId: ME.id,
        body: 'Batteur trouvé, merci !',
        editedAt: '2026-11-29T12:00:00.000Z',
      }),
    );
    await settle();

    expect(root.querySelector('textarea')).toBeNull();
    expect(root.textContent).toContain('Batteur trouvé, merci !');
    expect(root.querySelector('h2')!.textContent).toContain('modifiée');
  });

  it('son auteur la supprime après confirmation ; la liste est prévenue', async () => {
    await render(POST({ memberId: ME.id }), { memberId: ME.id, name: ME.name, photoVersion: null });

    root.querySelector<HTMLButtonElement>('[aria-label="Actions pour votre publication"]')!.click();
    await settle();
    button('Supprimer', document.body).click();
    await settle();
    button('Supprimer', document.body.querySelector('hlm-alert-dialog-content')!).click();
    const req = http.expectOne(`/api/posts/${POST().id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(deleted).toEqual([POST().id]);
  });
});
