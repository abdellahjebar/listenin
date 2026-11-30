import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import type { TrackComment } from '../../core/api/interactions-api';
import { CommentThread } from './comment-thread';

const TRACK_ID = '0123456789abcdef01234567';
const URL = `/api/tracks/${TRACK_ID}/comments`;
const COMMENT = (n: number, extra: Partial<TrackComment> = {}): TrackComment => ({
  id: String(n).padStart(24, 'a'),
  target: { type: 'track', id: TRACK_ID },
  author: { memberId: '76543210fedcba9876543210', name: `Membre ${n}`, photoVersion: null },
  body: `Commentaire ${n}`,
  createdAt: '2026-11-29T10:00:00.000Z',
  canDelete: false,
  ...extra,
});

describe('CommentThread (commentaires d’une piste, story 15)', () => {
  let fixture: ComponentFixture<CommentThread>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let changes: number[];

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** Ouvre le fil et répond au premier chargement. */
  async function open(items: TrackComment[], nextCursor: string | null = null): Promise<void> {
    fixture = TestBed.createComponent(CommentThread);
    fixture.componentRef.setInput('targetId', TRACK_ID);
    fixture.componentRef.setInput('targetLabel', 'Blues du dimanche');
    changes = [];
    fixture.componentInstance.countChange.subscribe((delta) => changes.push(delta));
    root = fixture.nativeElement as HTMLElement;
    await settle();
    http.expectOne((r) => r.url === URL && r.method === 'GET').flush({ items, nextCursor });
    await settle();
  }

  const textarea = () => root.querySelector('textarea')!;
  const submit = () => root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const type = (text: string) => {
    textarea().value = text;
    textarea().dispatchEvent(new Event('input'));
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommentThread],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('les commentaires, avec l’auteur vers son profil ; aucune violation axe', async () => {
    await open([COMMENT(2), COMMENT(1)]);

    const items = root.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]!.textContent).toContain('Membre 2');
    expect(items[0]!.querySelector('a')!.getAttribute('href')).toBe(
      '/musiciens/76543210fedcba9876543210',
    );
    expect(root.querySelector('[aria-label^="Supprimer"]')).toBeNull();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('aucun commentaire : un message le dit', async () => {
    await open([]);
    expect(root.textContent).toContain("Aucun commentaire pour l'instant");
  });

  it('publier : texte nettoyé, ajouté en tête, compteur +1, annonce', async () => {
    await open([COMMENT(1)]);
    expect(submit().disabled).toBe(true);

    type('  Superbe !  ');
    await settle();
    submit().click();
    const req = http.expectOne((r) => r.url === URL && r.method === 'POST');
    expect(req.request.body).toEqual({ body: 'Superbe !' });
    req.flush(COMMENT(9, { body: 'Superbe !', canDelete: true }));
    await settle();

    expect(root.querySelectorAll('li')[0]!.textContent).toContain('Superbe !');
    expect(textarea().value).toBe('');
    expect(changes).toEqual([1]);
    expect(root.querySelector('[aria-live="polite"]')!.textContent).toContain('Commentaire publié');
  });

  it('trop long : envoi impossible, champ marqué invalide', async () => {
    await open([]);

    type('a'.repeat(1001));
    await settle();

    expect(submit().disabled).toBe(true);
    expect(textarea().getAttribute('aria-invalid')).toBe('true');
    expect(root.textContent).toContain('1001/1000');
  });

  it('429 : message clair, le texte est gardé', async () => {
    await open([]);
    type('Encore un');
    await settle();

    submit().click();
    http
      .expectOne((r) => r.url === URL && r.method === 'POST')
      .flush(
        { error: { code: 'TooManyRequests', message: 'Trop de tentatives' } },
        { status: 429, statusText: 'Too Many Requests' },
      );
    await settle();

    expect(root.querySelector('[role="alert"]')!.textContent).toContain('réessayez plus tard');
    expect(textarea().value).toBe('Encore un');
    expect(changes).toEqual([]);
  });

  it('supprimer : confirmation, puis le commentaire disparaît et le compteur baisse', async () => {
    await open([COMMENT(1, { canDelete: true })]);

    root
      .querySelector<HTMLButtonElement>('[aria-label="Supprimer le commentaire de Membre 1"]')!
      .click();
    await settle();
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('hlm-alert-dialog-content button'))
      .find((b) => b.textContent?.trim() === 'Supprimer')!
      .click();
    const req = http.expectOne(`${URL}/${COMMENT(1).id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(root.querySelectorAll('li')).toHaveLength(0);
    expect(changes).toEqual([-1]);
  });

  it('« Voir plus » : la suite par curseur, ajoutée à la fin', async () => {
    await open([COMMENT(3)], 'curseur');

    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Voir plus'))!
      .click();
    const req = http.expectOne((r) => r.url === URL && r.params.get('before') === 'curseur');
    req.flush({ items: [COMMENT(2)], nextCursor: null });
    await settle();

    expect(Array.from(root.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      expect.stringContaining('Commentaire 3'),
      expect.stringContaining('Commentaire 2'),
    ]);
    expect(root.textContent).not.toContain('Voir plus');
  });

  it('panne au chargement : message et Réessayer', async () => {
    fixture = TestBed.createComponent(CommentThread);
    fixture.componentRef.setInput('targetId', TRACK_ID);
    fixture.componentRef.setInput('targetLabel', 'Blues du dimanche');
    root = fixture.nativeElement as HTMLElement;
    await settle();
    http.expectOne(URL + '?limit=20').flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelector('[role="alert"]')!.textContent).toContain('pas pu être chargés');
  });
});
