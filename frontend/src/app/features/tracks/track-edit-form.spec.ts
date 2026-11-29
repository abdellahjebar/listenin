import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Track } from '../../core/api/tracks-api';
import { TrackEditForm } from './track-edit-form';

const TRACK: Track = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: '0123456789abcdef01234567',
  title: 'Blues du dimanche',
  role: 'bass-guitar',
  credits: 'Piano : Nina',
  caption: '',
  visibility: 'private',
  durationSeconds: 30,
  peaks: null,
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  createdAt: '2026-11-29T10:00:00.000Z',
};

describe('TrackEditForm (modifier une piste, A10)', () => {
  let fixture: ComponentFixture<TrackEditForm>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let saved: Track[];
  let vanished: string[];
  let cancelled: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrackEditForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(TrackEditForm);
    fixture.componentRef.setInput('track', TRACK);
    http = TestBed.inject(HttpTestingController);
    root = fixture.nativeElement as HTMLElement;
    saved = [];
    vanished = [];
    cancelled = 0;
    fixture.componentInstance.saved.subscribe((t) => saved.push(t));
    fixture.componentInstance.vanished.subscribe((id) => vanished.push(id));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const input = (id: string) =>
    root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
  const labelRow = (id: string) => root.querySelector(`label[for="${id}"]`)!.parentElement!;

  function type(id: string, value: string): void {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('préremplie avec la piste, rôle en libellé français', () => {
    expect(input('track-edit-title').value).toBe('Blues du dimanche');
    expect(input('track-edit-role').value).toBe('Basse électrique');
    expect(input('track-edit-credits').value).toBe('Piano : Nina');
  });

  it('enregistre : PATCH nettoyé, la piste modifiée est rendue à la page', async () => {
    type('track-edit-title', '  Blues du mardi  ');
    await submit();

    const req = http.expectOne(`/api/tracks/${TRACK.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      title: 'Blues du mardi',
      role: 'bass-guitar',
      credits: 'Piano : Nina',
      caption: '',
    });
    req.flush({ ...TRACK, title: 'Blues du mardi' });
    await settle();

    expect(saved[0]?.title).toBe('Blues du mardi');
  });

  it('titre vide : « Obligatoire », rien d’envoyé', async () => {
    type('track-edit-title', '   ');
    await submit();

    http.expectNone(`/api/tracks/${TRACK.id}`);
    expect(labelRow('track-edit-title').textContent).toContain('Obligatoire');
  });

  it('refus du serveur sur un champ : « Refusé » sur sa ligne', async () => {
    await submit();

    http.expectOne(`/api/tracks/${TRACK.id}`).flush(
      {
        error: {
          code: 'ValidationError',
          message: 'Requête invalide',
          details: [{ target: 'credits', message: 'trop long' }],
        },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();

    expect(labelRow('track-edit-credits').textContent).toContain('Refusé');
  });

  it('piste supprimée ailleurs (404) : la page est prévenue', async () => {
    await submit();

    http
      .expectOne(`/api/tracks/${TRACK.id}`)
      .flush(
        { error: { code: 'NotFound', message: 'Ressource inconnue' } },
        { status: 404, statusText: 'Not Found' },
      );
    await settle();

    expect(vanished).toEqual([TRACK.id]);
  });

  it('panne : message général ; Annuler prévient la page', async () => {
    await submit();
    http
      .expectOne(`/api/tracks/${TRACK.id}`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('n’a pas abouti');

    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Annuler')!
      .click();
    expect(cancelled).toBe(1);
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
