import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Track } from '../../core/api/tracks-api';
import { SessionStore } from '../../core/session/session-store';
import MyTracksPage from './my-tracks-page';

const TRACK: Track = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: '0123456789abcdef01234567',
  title: 'Blues du dimanche',
  role: 'bass-guitar',
  credits: '',
  visibility: 'private',
  durationSeconds: 30,
  peaks: null,
  createdAt: '2026-11-29T10:00:00.000Z',
};
const PAGE = { items: [] as Track[], page: 1, pageSize: 50, total: 0 };

describe('MyTracksPage (« Mes pistes », story 7)', () => {
  let fixture: ComponentFixture<MyTracksPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [MyTracksPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    TestBed.inject(SessionStore).signedIn({
      id: TRACK.memberId,
      name: 'Max Roach',
      email: 'max@example.com',
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MyTracksPage);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    document.body.querySelectorAll('hlm-dialog-content').forEach((el) => el.remove());
    http.verify();
    vi.restoreAllMocks();
  });

  async function answer(flush: (req: ReturnType<HttpTestingController['expectOne']>) => void) {
    flush(http.expectOne((r) => r.url === '/api/tracks/mine'));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const button = (text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;

  it('chargement, puis mes pistes, privées comprises, dans le lecteur', async () => {
    expect(root.querySelector('[aria-label="Chargement de mes pistes"]')).not.toBeNull();

    await answer((req) => req.flush({ ...PAGE, items: [TRACK], total: 1 }));

    expect(root.querySelector('app-music-player')?.textContent).toContain('Max Roach · Basse');
    expect(button('Déposer une piste')).toBeDefined();
  });

  it('aucune piste : état vide avec « Déposer une piste », qui ouvre la Dialog', async () => {
    await answer((req) => req.flush(PAGE));

    expect(root.textContent).toContain("Aucune piste pour l'instant");
    button('Déposer une piste').click();
    await fixture.whenStable();

    expect(document.body.querySelector('hlm-dialog-content')?.textContent).toContain(
      'Déposer une piste',
    );
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('erreur de chargement : message et « Réessayer »', async () => {
    await answer((req) => req.flush(null, { status: 500, statusText: 'Server Error' }));

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas pu être chargées');
    button('Réessayer').click();
    await answer((req) => req.flush(PAGE));
    expect(root.textContent).toContain("Aucune piste pour l'instant");
  });
});
