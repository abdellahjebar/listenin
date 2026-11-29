import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpEventType } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Track } from '../../core/api/tracks-api';
import { TrackUploadForm } from './track-upload-form';

const TRACK: Track = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: '0123456789abcdef01234567',
  title: 'Blues du dimanche',
  role: 'bass-guitar',
  credits: '',
  caption: '',
  visibility: 'private',
  durationSeconds: 30,
  peaks: null,
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  createdAt: '2026-11-29T10:00:00.000Z',
};

const mp3 = (name = 'blues_du-dimanche.mp3') => new File(['son'], name, { type: 'audio/mpeg' });

describe('TrackUploadForm (déposer une piste, story 6)', () => {
  let fixture: ComponentFixture<TrackUploadForm>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let uploaded: Track[];
  let cancelled: number;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [TrackUploadForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(TrackUploadForm);
    http = TestBed.inject(HttpTestingController);
    root = fixture.nativeElement as HTMLElement;
    uploaded = [];
    cancelled = 0;
    fixture.componentInstance.uploaded.subscribe((track) => uploaded.push(track));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const component = () => fixture.componentInstance;
  const button = (text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim().startsWith(text) || b.getAttribute('aria-label') === text,
    )!;
  const labelRow = (id: string) => root.querySelector(`label[for="${id}"]`)!.parentElement!;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function choose(file: File): Promise<void> {
    await component().selectFile(file);
    await settle();
  }

  /** Remplit le formulaire comme l'aurait fait l'utilisateur. */
  async function fillValid(): Promise<void> {
    await choose(mp3());
    component()['model'].update((m) => ({ ...m, role: 'bass-guitar', attestation: true }));
    await settle();
  }

  async function submit(): Promise<void> {
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  it('envoi sans rien : le fichier manquant d’abord (focus), puis les champs', async () => {
    await submit();

    http.expectNone('/api/tracks');
    expect(root.querySelector('#track-file-error')?.textContent).toContain('Choisissez un morceau');
    expect(document.activeElement?.textContent?.trim()).toBe('Choisir un fichier');
    expect(labelRow('track-role').textContent).toContain('Obligatoire');
  });

  it('format refusé avant tout envoi', async () => {
    await choose(new File(['x'], 'morceau.wav', { type: 'audio/wav' }));

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Format refusé');
    expect(root.querySelector('[hlmAttachment]')).toBeNull();
  });

  it('fichier choisi : titre prérempli, carte du fichier, appareil sans décodage accepté', async () => {
    await choose(mp3());

    expect(root.querySelector<HTMLInputElement>('#track-title')!.value).toBe('blues du dimanche');
    const card = root.querySelector('[hlmAttachment]')!;
    expect(card.textContent).toContain('blues_du-dimanche.mp3');
    expect(card.getAttribute('data-state')).toBe('idle');
  });

  it('morceau de plus de 15 minutes : refusé dès l’analyse', async () => {
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = () =>
          Promise.resolve({
            duration: 1000,
            numberOfChannels: 1,
            getChannelData: () => new Float32Array(10),
          });
      },
    );

    await choose(mp3());

    expect(root.querySelector('[hlmAttachment]')!.getAttribute('data-state')).toBe('error');
    expect(root.textContent).toContain('15 minutes au plus');
  });

  it('A8 : envoi avec progression, puis la piste est rendue au parent', async () => {
    await fillValid();
    await submit();

    const req = http.expectOne('/api/tracks');
    const body = req.request.body as FormData;
    expect(body.get('title')).toBe('blues du dimanche');
    expect(body.get('role')).toBe('bass-guitar');
    expect(body.get('attestation')).toBe('true');
    expect(body.get('caption')).toBe('');
    expect(body.get('peaks')).toBeNull();
    expect((body.get('file') as File).name).toBe('blues_du-dimanche.mp3');

    req.event({ type: HttpEventType.UploadProgress, loaded: 50, total: 100 });
    await settle();
    expect(root.querySelector('hlm-progress')).not.toBeNull();
    expect(root.textContent).toContain('Envoi · 50 %');
    expect(button('Envoi').disabled).toBe(true);

    req.flush(TRACK);
    await settle();
    expect(uploaded).toEqual([TRACK]);
  });

  it('annuler l’envoi : la requête est interrompue, le fichier reste choisi', async () => {
    await fillValid();
    await submit();
    const req = http.expectOne('/api/tracks');

    button("Annuler l'envoi").click();
    await settle();

    expect(req.cancelled).toBe(true);
    expect(root.querySelector('[hlmAttachment]')!.getAttribute('data-state')).toBe('idle');
    expect(button('Déposer').disabled).toBe(false);
  });

  it('format refusé par le serveur : message sur le fichier', async () => {
    await fillValid();
    await submit();

    http
      .expectOne('/api/tracks')
      .flush(
        { error: { code: 'UnsupportedAudioFormat', message: 'Format refusé' } },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();

    expect(root.querySelector('[hlmAttachment]')!.getAttribute('data-state')).toBe('error');
    expect(root.textContent).toContain('MP3 ou AAC (.m4a) seulement');
  });

  it('champ refusé par le serveur : « Refusé » sur sa ligne', async () => {
    await fillValid();
    await submit();

    http.expectOne('/api/tracks').flush(
      {
        error: {
          code: 'ValidationError',
          message: 'Requête invalide',
          details: [{ target: 'title', message: 'trop long' }],
        },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();

    expect(labelRow('track-title').textContent).toContain('Refusé');
    expect(uploaded).toEqual([]);
  });

  it('20 dépôts par jour atteints (429) : message en tête', async () => {
    await fillValid();
    await submit();

    http.expectOne('/api/tracks').flush(null, { status: 429, statusText: 'Too Many Requests' });
    await settle();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('20 dépôts par jour');
  });

  it('retirer le fichier rend la zone de dépôt ; Annuler prévient le parent', async () => {
    await choose(mp3());

    button('Retirer le fichier').click();
    await settle();
    expect(root.querySelector('hlm-empty')).not.toBeNull();

    button('Annuler').click();
    expect(cancelled).toBe(1);
  });

  it('ACC-1 : aucune violation axe, zone vide puis fichier choisi', async () => {
    const options = { rules: { 'color-contrast': { enabled: false } } };
    expect((await axe.run(root, options)).violations).toEqual([]);

    await choose(mp3());
    expect((await axe.run(root, options)).violations).toEqual([]);
  });
});
