import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';
import { authGuard } from '../../core/session/guards';
import { SessionStore } from '../../core/session/session-store';
import MusicianPage from './musician-page';
import { notSelfGuard } from './not-self.guard';

@Component({ template: '' })
class Blank {}

const ME = {
  id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  photoVersion: null,
};
const NINA = {
  memberId: '0123456789abcdef01234567',
  name: 'Nina Simone',
  instruments: ['piano'],
  genres: ['jazz'],
  city: 'Nice',
  bio: 'Pianiste de jazz.',
  contact: 'nina@example.com',
  joinedAt: '2026-11-02T10:00:00.000Z',
};
const OTHER = { ...NINA, memberId: '76543210fedcba9876543210', name: 'Miles Davis' };
const EMPTY_PAGE = { items: [], page: 1, pageSize: 50, total: 0 };
const TRACK = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: NINA.memberId,
  title: 'Blues du dimanche',
  role: 'piano',
  credits: '',
  caption: '',
  visibility: 'members',
  durationSeconds: 136,
  peaks: null,
  createdAt: '2026-11-29T10:00:00.000Z',
};

type Answer = (req: ReturnType<HttpTestingController['expectOne']>) => void;
const notFound: Answer = (req) =>
  req.flush(
    { error: { code: 'ProfileNotFound', message: 'Profil introuvable' } },
    { status: 404, statusText: 'Not Found' },
  );

describe('MusicianPage (« Profil d’un musicien », story 5)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    // Les onglets de Spartan mesurent leur liste : jsdom n'a pas ResizeObserver.
    globalThis.ResizeObserver ??= class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            canActivate: [authGuard],
            children: [
              { path: 'musiciens/:id', canActivate: [notSelfGuard], component: MusicianPage },
              { path: 'profil', component: Blank },
              { path: 'decouvrir', component: Blank },
            ],
          },
          { path: 'connexion', component: Blank },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Les actions du profil (« Écrire », bloquer, story 16) lisent la liste des blocages.
    for (const req of http.match('/api/blocks')) req.flush({ items: [] });
    for (const req of http.match((r) => r.url.endsWith('/stats')))
      req.flush({ tracks: 0, posts: 0, likesReceived: 0 });
    for (const req of http.match((r) => r.url.endsWith('/posts')))
      req.flush({ items: [], nextCursor: null });
    http.verify();
  });

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
    await harness.fixture.whenStable();
  }

  async function open(id: string, answer: Answer, tracks: Answer = (req) => req.flush(EMPTY_PAGE)) {
    const navigation = harness.navigateByUrl(`/musiciens/${id}`);
    await harness.fixture.whenStable();
    const root = harness.routeNativeElement!;
    const loading = root.querySelector('[aria-busy="true"]');
    answer(http.expectOne(`/api/profiles/${id}`));
    await navigation;
    await settle();
    // Profil trouvé : ses morceaux sont demandés ensuite.
    for (const req of http.match((r) => r.url === `/api/profiles/${id}/tracks`)) {
      tracks(req);
    }
    for (const req of http.match('/api/blocks')) req.flush({ items: [] });
    // Ses publications (story 17) et ses chiffres (#137).
    for (const req of http.match((r) => r.url.endsWith('/stats')))
      req.flush({ tracks: 0, posts: 0, likesReceived: 0 });
    for (const req of http.match((r) => r.url.endsWith('/posts')))
      req.flush({ items: [], nextCursor: null });
    await settle();
    return { root: harness.routeNativeElement!, loading };
  }

  describe('membre connecté', () => {
    beforeEach(() => TestBed.inject(SessionStore).signedIn(ME));

    it('chargement (Skeleton), puis la fiche en lecture seule, nom dans l’onglet', async () => {
      const { root, loading } = await open(NINA.memberId, (req) => req.flush(NINA));

      expect(loading).not.toBeNull();
      expect(root.querySelector('h1')?.textContent).toBe('Nina Simone');
      expect(root.textContent).toContain('Piano');
      expect(root.querySelector('a[href="mailto:nina@example.com"]')).not.toBeNull();
      // Aucune modification possible : seules les actions de messagerie (story 16).
      expect(
        Array.from(root.querySelectorAll('app-profile-card button'))
          .filter((b) => !b.closest('app-musician-actions'))
          .map((b) => b.textContent),
      ).toEqual([]);
      expect(root.querySelector('app-musician-actions')?.textContent).toContain('Écrire');
      expect(TestBed.inject(Title).getTitle()).toBe('Nina Simone · ListenIn');
    });

    it('F1 : section Morceaux vide, sans bouton ni compte de pistes', async () => {
      const { root } = await open(NINA.memberId, (req) => req.flush(NINA));

      const tracks = root.querySelector('[hlmTabsContent="morceaux"]')!;
      expect(tracks.textContent).toContain('Aucun morceau partagé');
      expect(tracks.querySelector('a, button')).toBeNull();
      const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
      expect(result.violations).toEqual([]);
    });

    it('story 5 : ses morceaux membres dans le lecteur, avec la liste', async () => {
      const { root } = await open(
        NINA.memberId,
        (req) => req.flush(NINA),
        (req) => req.flush({ ...EMPTY_PAGE, items: [TRACK], total: 1 }),
      );

      const player = root.querySelector('app-music-player')!;
      expect(player.textContent).toContain('Blues du dimanche');
      expect(player.textContent).toContain('Nina Simone · Piano');
      expect(player.querySelector('[aria-label="Liste des morceaux"]')?.children.length).toBe(1);
    });

    it('morceaux impossibles à charger : message annoncé, la fiche reste', async () => {
      const { root } = await open(
        NINA.memberId,
        (req) => req.flush(NINA),
        (req) => req.flush(null, { status: 500, statusText: 'Server Error' }),
      );

      expect(root.querySelector('h1')?.textContent).toBe('Nina Simone');
      expect(
        root.querySelector('[hlmTabsContent="morceaux"] [role="alert"]')?.textContent,
      ).toContain('Les morceaux n');
    });

    it('404 : « introuvable » et retour vers Découvrir', async () => {
      const { root } = await open(NINA.memberId, notFound);

      expect(root.querySelector('h1')?.textContent).toContain('Ce musicien est introuvable');
      expect(root.querySelector('a[href="/decouvrir"]')).not.toBeNull();
      const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
      expect(result.violations).toEqual([]);
    });

    it('identifiant mal formé (400) : même état « introuvable »', async () => {
      const { root } = await open('pas-un-identifiant', (req) =>
        req.flush(
          { error: { code: 'ValidationFailed', message: 'Requête invalide' } },
          { status: 400, statusText: 'Bad Request' },
        ),
      );

      expect(root.textContent).toContain('Ce musicien est introuvable');
    });

    it('panne : message annoncé, « Réessayer » recharge le profil', async () => {
      const { root } = await open(NINA.memberId, (req) =>
        req.flush(null, { status: 503, statusText: 'Unavailable' }),
      );
      expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas pu être chargé');

      root.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
      http.expectOne(`/api/profiles/${NINA.memberId}`).flush(NINA);
      await settle();
      http.expectOne((r) => r.url === `/api/profiles/${NINA.memberId}/tracks`).flush(EMPTY_PAGE);
      await settle();

      expect(harness.routeNativeElement!.querySelector('h1')?.textContent).toBe('Nina Simone');
    });

    it('d’un musicien à l’autre : la page recharge le nouveau profil', async () => {
      await open(NINA.memberId, (req) => req.flush(NINA));

      const { root } = await open(OTHER.memberId, (req) => req.flush(OTHER));

      expect(root.querySelector('h1')?.textContent).toBe('Miles Davis');
    });

    it('son propre identifiant : direction « Mon profil », sans appel à l’API', async () => {
      await harness.navigateByUrl(`/musiciens/${ME.id}`);

      http.expectNone(`/api/profiles/${ME.id}`);
      expect(TestBed.inject(Router).url).toBe('/profil');
    });
  });

  it('A6 : un visiteur est envoyé à la connexion, avec retour prévu', async () => {
    await harness.navigateByUrl(`/musiciens/${NINA.memberId}`);

    http.expectNone(`/api/profiles/${NINA.memberId}`);
    expect(TestBed.inject(Router).url).toBe(`/connexion?retour=%2Fmusiciens%2F${NINA.memberId}`);
  });
});
