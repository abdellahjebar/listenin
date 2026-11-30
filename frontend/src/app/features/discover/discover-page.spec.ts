import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import type { DiscoverItem, DiscoverPage } from '../../core/api/tracks-api';
import { TRACK } from '../../shared/audio/audio.testing';
import DiscoverPageComponent from './discover-page';

const PROFILE = {
  memberId: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  instruments: ['piano'],
  genres: [],
  city: '',
  bio: '',
  contact: null,
};

const item = (n: number, caption = ''): DiscoverItem => ({
  kind: 'track',
  track: { ...TRACK, id: String(n).padStart(24, 'a'), title: `Morceau ${n}`, caption },
  musician: {
    memberId: '76543210fedcba9876543210',
    name: 'Nina Simone',
    photoVersion: null,
    city: 'Nice',
    instruments: ['piano'],
    genres: [],
  },
});
const page = (items: DiscoverItem[], nextCursor: string | null = null): DiscoverPage => ({
  items,
  nextCursor,
});

type Answer = (req: ReturnType<HttpTestingController['expectOne']>) => void;

describe('DiscoverPage (« Découvrir », story 10)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<DiscoverPageComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [DiscoverPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function open(feed: Answer, profile: Answer = (req) => req.flush(PROFILE)) {
    fixture = TestBed.createComponent(DiscoverPageComponent);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    profile(http.expectOne('/api/profiles/me'));
    feed(http.expectOne((r) => r.url === '/api/tracks/discover' && !r.params.has('before')));
    await settle();
  }

  const banner = () => root.querySelector('[aria-label="Profil à compléter"]');
  const articles = () => Array.from(root.querySelectorAll<HTMLElement>('[role="article"]'));
  const moreButton = () =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Charger la suite'),
    );

  it('le fil : des publications dans un fil accessible, de la plus récente à la plus ancienne', async () => {
    await open((req) => req.flush(page([item(2, 'Je cherche un batteur !'), item(1)])));

    const feed = root.querySelector('[role="feed"]')!;
    expect(feed.getAttribute('aria-labelledby')).toBe('discover-title');
    expect(articles().map((a) => a.getAttribute('aria-posinset'))).toEqual(['1', '2']);
    expect(articles()[0]!.textContent).toContain('Je cherche un batteur !');
    expect(root.textContent).toContain('Vous avez tout vu');
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('« Charger plus » : la suite par curseur, le focus va au premier morceau ajouté', async () => {
    await open((req) => req.flush(page([item(4), item(3)], 'curseur-1')));

    moreButton()!.click();
    await fixture.whenStable();
    const next = http.expectOne((r) => r.params.get('before') === 'curseur-1');
    expect(root.querySelector('[role="feed"]')!.getAttribute('aria-busy')).toBe('true');
    next.flush(page([item(2), item(1)]));
    await settle();
    await new Promise((resolve) => setTimeout(resolve));

    expect(articles()).toHaveLength(4);
    expect(document.activeElement).toBe(articles()[2]);
    expect(moreButton()).toBeUndefined();
  });

  it('la suite échoue : message, et « Réessayer » relance la même portion', async () => {
    await open((req) => req.flush(page([item(2)], 'curseur-1')));

    moreButton()!.click();
    http
      .expectOne((r) => r.params.get('before') === 'curseur-1')
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('La suite n');
    const retry = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Réessayer'),
    )!;
    retry.click();
    http.expectOne((r) => r.params.get('before') === 'curseur-1').flush(page([item(1)]));
    await settle();
    expect(articles()).toHaveLength(2);
  });

  it('fil mixte : une publication parmi les pistes, dans l’ordre du serveur (story 17)', async () => {
    const post: DiscoverItem = {
      kind: 'post',
      post: {
        id: 'c'.repeat(24),
        memberId: '76543210fedcba9876543210',
        body: 'Qui joue samedi ?',
        createdAt: '2026-11-29T10:00:00.000Z',
        editedAt: null,
        likeCount: 0,
        likedByMe: false,
        commentCount: 0,
      },
      musician: {
        memberId: '76543210fedcba9876543210',
        name: 'Max Roach',
        photoVersion: null,
        city: '',
        instruments: [],
        genres: [],
      },
    };
    await open((req) => req.flush(page([item(1), post, item(2)])));

    expect(articles().map((a) => a.getAttribute('aria-posinset'))).toEqual(['1', '2', '3']);
    expect(articles()[1]!.textContent).toContain('Qui joue samedi ?');
    expect(root.querySelector('app-post-composer')).not.toBeNull();
  });

  it('ACC-5 : aucun morceau, état vide explicite', async () => {
    await open((req) => req.flush(page([])));

    expect(root.textContent).toContain("Rien dans le fil pour l'instant");
    expect(root.querySelector('[role="feed"]')).toBeNull();
  });

  it('panne au chargement : message et « Réessayer »', async () => {
    await open((req) => req.flush(null, { status: 500, statusText: 'Server Error' }));
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas pu être chargé');

    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Réessayer'))!
      .click();
    http.expectOne((r) => r.url === '/api/tracks/discover').flush(page([item(1)]));
    await settle();
    expect(articles()).toHaveLength(1);
  });

  it('rappel « Complétez votre profil » : sans instrument ou sans profil, pas sinon', async () => {
    await open(
      (req) => req.flush(page([])),
      (req) => req.flush({ ...PROFILE, instruments: [] }),
    );
    expect(banner()?.querySelector('a')?.getAttribute('href')).toBe('/bienvenue');
    fixture.destroy();

    await open(
      (req) => req.flush(page([])),
      (req) =>
        req.flush(
          { error: { code: 'ProfileMissing', message: 'x' } },
          { status: 404, statusText: 'Not Found' },
        ),
    );
    expect(banner()).not.toBeNull();
    fixture.destroy();

    await open((req) => req.flush(page([])));
    expect(banner()).toBeNull();
  });
});
