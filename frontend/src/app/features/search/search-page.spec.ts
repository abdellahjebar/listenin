import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';
import { TRACK } from '../../shared/audio/audio.testing';
import SearchPage from './search-page';

const MUSICIAN = (n: number) => ({
  memberId: String(n).padStart(24, '0'),
  name: `Musicien ${n}`,
  photoVersion: null,
  city: 'Nice',
  instruments: ['electric-guitar'],
  genres: ['blues'],
});
const musicianPage = (count: number, total = count, page = 1) => ({
  items: Array.from({ length: count }, (_, i) => MUSICIAN(i + 1)),
  page,
  pageSize: 20,
  total,
});

describe('SearchPage (« Rechercher », stories 11 et 12)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'recherche', component: SearchPage }]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
    await harness.fixture.whenStable();
  }

  async function open(url: string): Promise<HTMLElement> {
    await harness.navigateByUrl(url);
    await settle();
    return harness.routeNativeElement!;
  }

  const musicianSearch = () => http.expectOne((r) => r.url === '/api/profiles/search');
  const trackSearch = () => http.expectOne((r) => r.url === '/api/tracks/search');
  const submit = (root: HTMLElement, index = 0) =>
    root.querySelectorAll('form')[index]!.dispatchEvent(new Event('submit', { cancelable: true }));

  it('sans critère : aucun appel ; le formulaire est prêt', async () => {
    const root = await open('/recherche');

    http.expectNone((r) => r.url.includes('/search'));
    expect(root.querySelector('#search-instrument')).not.toBeNull();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('les critères de l’adresse lancent la recherche ; résultats annoncés, cartes vers les profils', async () => {
    const root = await open('/recherche?instrument=electric-guitar&genre=blues&ville=nice');

    const req = musicianSearch();
    expect(req.request.params.get('instrument')).toBe('electric-guitar');
    expect(req.request.params.get('genre')).toBe('blues');
    expect(req.request.params.get('city')).toBe('nice');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(musicianPage(2));
    await settle();

    expect(root.querySelector('#musician-results')?.textContent).toContain('2 musiciens trouvés');
    expect(root.querySelectorAll('app-musician-card')).toHaveLength(2);
    expect(root.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '2 musiciens trouvés',
    );
    expect(root.querySelector<HTMLInputElement>('#search-city')!.value).toBe('nice');
  });

  it('envoyer sans critère : message, aucune recherche', async () => {
    const root = await open('/recherche');

    submit(root);
    await settle();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('au moins un critère');
    http.expectNone((r) => r.url.includes('/search'));
  });

  it('envoyer : les critères vont dans l’adresse, puis le focus va aux résultats', async () => {
    const root = await open('/recherche');
    const city = root.querySelector<HTMLInputElement>('#search-city')!;
    city.value = 'Antibes';
    city.dispatchEvent(new Event('input'));

    submit(root);
    await settle();

    expect(TestBed.inject(Router).url).toBe('/recherche?ville=Antibes');
    musicianSearch().flush(musicianPage(1));
    await settle();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.id).toBe('musician-results');
  });

  it('aucun musicien : proposer d’élargir en retirant un critère', async () => {
    const root = await open('/recherche?instrument=harp&ville=nice');
    musicianSearch().flush(musicianPage(0));
    await settle();

    const buttons = Array.from(root.querySelectorAll('hlm-empty button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(buttons).toEqual(["Retirer l'instrument", 'Retirer la ville']);

    root.querySelectorAll<HTMLButtonElement>('hlm-empty button')[1]!.click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/recherche?instrument=harp');
    musicianSearch().flush(musicianPage(0));
    await settle();
  });

  it('page 2 : demandée au serveur, et indiquée dans le titre de l’onglet', async () => {
    await open('/recherche?ville=nice&page=2');

    const req = musicianSearch();
    expect(req.request.params.get('page')).toBe('2');
    req.flush(musicianPage(5, 25, 2));
    await settle();

    expect(TestBed.inject(Title).getTitle()).toBe('Rechercher (page 2) · ListenIn');
    expect(harness.routeNativeElement!.querySelector('app-page-links nav')).not.toBeNull();
  });

  it('onglet Morceaux : mots du titre, résultats en publications', async () => {
    const root = await open('/recherche?onglet=morceaux&q=blues');

    const req = trackSearch();
    expect(req.request.params.get('q')).toBe('blues');
    req.flush({
      items: [{ track: TRACK, musician: { ...MUSICIAN(1), name: 'Jimi Leclerc' } }],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    await settle();

    expect(root.querySelector('#track-results')?.textContent).toContain('1 morceau trouvé');
    expect(root.querySelector('app-track-post')?.textContent).toContain('Jimi Leclerc');
  });

  it('aucun morceau : rappel de la recherche par mots entiers', async () => {
    const root = await open('/recherche?onglet=morceaux&q=blu');
    trackSearch().flush({ items: [], page: 1, pageSize: 20, total: 0 });
    await settle();

    expect(root.textContent).toContain('mots entiers');
  });

  it('panne : message d’erreur', async () => {
    const root = await open('/recherche?ville=nice');
    musicianSearch().flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas abouti');
  });
});
