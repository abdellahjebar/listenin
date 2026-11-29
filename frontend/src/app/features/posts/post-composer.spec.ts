import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Post } from '../../core/api/posts-api';
import { PostComposer } from './post-composer';
import { POST } from './posts.testing';

describe('PostComposer (« Publier », story 17)', () => {
  let fixture: ComponentFixture<PostComposer>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let published: Post[];

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const textarea = () => root.querySelector('textarea')!;
  const submit = () => root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const type = async (text: string) => {
    textarea().value = text;
    textarea().dispatchEvent(new Event('input'));
    await settle();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostComposer],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PostComposer);
    published = [];
    fixture.componentInstance.published.subscribe((post) => published.push(post));
    root = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => http.verify());

  it('vide : « Publier » désactivé ; aucune violation axe', async () => {
    expect(submit().disabled).toBe(true);
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('publier : texte nettoyé, la publication remonte, le champ se vide', async () => {
    await type('  Concert samedi !  ');

    submit().click();
    const req = http.expectOne('/api/posts');
    expect(req.request.body).toEqual({ body: 'Concert samedi !' });
    req.flush(POST({ body: 'Concert samedi !' }));
    await settle();

    expect(published.map((post) => post.body)).toEqual(['Concert samedi !']);
    expect(textarea().value).toBe('');
  });

  it('trop long : impossible ; 429 : message clair, le texte est gardé', async () => {
    await type('a'.repeat(1001));
    expect(submit().disabled).toBe(true);
    expect(root.textContent).toContain('1001/1000');

    await type('Encore une');
    submit().click();
    http
      .expectOne('/api/posts')
      .flush(
        { error: { code: 'TooManyRequests', message: 'x' } },
        { status: 429, statusText: 'Too Many' },
      );
    await settle();

    expect(root.querySelector('[role="alert"]')!.textContent).toContain('10 fois aujourd’hui');
    expect(textarea().value).toBe('Encore une');
  });
});
