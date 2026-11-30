import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';
import { SessionStore } from '../../core/session/session-store';
import ProfilePage from './profile-page';

@Component({ template: '' })
class Blank {}

const PROFILE = {
  memberId: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  instruments: ['electric-guitar'],
  genres: ['blues'],
  city: 'Nice',
  bio: 'Guitariste blues.',
  contact: null,
  joinedAt: '2026-11-02T10:00:00.000Z',
};

const EMPTY_PAGE = { items: [], page: 1, pageSize: 50, total: 0 };
const SHARED = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: '0123456789abcdef01234567',
  title: 'Blues du dimanche',
  role: 'electric-guitar',
  credits: '',
  caption: '',
  visibility: 'members',
  durationSeconds: 30,
  peaks: null,
  createdAt: '2026-11-29T10:00:00.000Z',
};

describe('ProfilePage (« Mon profil », story 3)', () => {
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
          { path: 'profil', component: ProfilePage },
          { path: '', component: Blank },
        ]),
      ],
    }).compileComponents();
    TestBed.inject(SessionStore).signedIn({
      id: PROFILE.memberId,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      photoVersion: null,
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    document.body.querySelectorAll('hlm-dialog-content').forEach((el) => el.remove());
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

  type Answer = (req: ReturnType<HttpTestingController['expectOne']>) => void;

  async function open(
    url: string,
    answer: Answer,
    tracks: Answer = (req) => req.flush(EMPTY_PAGE),
  ) {
    const navigation = harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    const root = harness.routeNativeElement!;
    const loading = root.querySelector('[aria-busy="true"]');
    answer(http.expectOne('/api/profiles/me'));
    await navigation;
    await settle();
    // Profil chargé : ses morceaux ouverts aux membres sont demandés ensuite (#90).
    for (const req of http.match((r) => r.url === `/api/profiles/${PROFILE.memberId}/tracks`)) {
      tracks(req);
    }
    // Mes publications (story 17) et mes chiffres (#137).
    for (const req of http.match((r) => r.url.endsWith('/stats')))
      req.flush({ tracks: 0, posts: 0, likesReceived: 0 });
    for (const req of http.match((r) => r.url.endsWith('/posts')))
      req.flush({ items: [], nextCursor: null });
    await settle();
    return { root, loading };
  }

  const dialog = () => document.body.querySelector('hlm-dialog-content');
  const button = (root: HTMLElement, text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    )!;

  it('chargement (Skeleton), puis la fiche et « Modifier mon profil »', async () => {
    const { root, loading } = await open('/profil', (req) => req.flush(PROFILE));

    expect(loading).not.toBeNull();
    expect(root.querySelector('h1')?.textContent).toBe('Ada Lovelace');
    expect(button(root, 'Modifier mon profil')).toBeDefined();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('photo (story 19) : un bouton nommé sur l’avatar ouvre la Dialog « Photo de profil »', async () => {
    const { root } = await open('/profil', (req) => req.flush(PROFILE));

    const camera = root.querySelector<HTMLButtonElement>(
      'button[aria-label="Ajouter une photo de profil"]',
    )!;
    expect(camera).not.toBeNull();
    camera.click();
    await settle();

    expect(dialog()?.querySelector('h2')?.textContent).toBe('Photo de profil');
    expect(dialog()?.querySelector('app-photo-editor')).not.toBeNull();
  });

  it('profil absent (404) : invitation à le compléter, nom de la session prérempli', async () => {
    const { root } = await open('/profil', (req) =>
      req.flush(
        { error: { code: 'ProfileMissing', message: 'Profil absent' } },
        { status: 404, statusText: 'Not Found' },
      ),
    );

    expect(root.textContent).toContain('Votre profil est vide');
    button(root, 'Compléter mon profil').click();
    await settle();
    expect(dialog()?.querySelector<HTMLInputElement>('#profile-name')?.value).toBe('Ada Lovelace');
  });

  it('panne du serveur : message d’erreur annoncé', async () => {
    const { root } = await open('/profil', (req) =>
      req.flush(null, { status: 500, statusText: 'Server Error' }),
    );

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas pu être chargé');
  });

  it('modifier : Dialog préremplie ; enregistré, elle se ferme et la fiche change', async () => {
    const { root } = await open('/profil', (req) => req.flush(PROFILE));
    button(root, 'Modifier mon profil').click();
    await settle();

    expect(dialog()?.textContent).toContain('Modifier mon profil');
    const city = dialog()!.querySelector<HTMLInputElement>('#profile-city')!;
    expect(city.value).toBe('Nice');
    city.value = 'Antibes';
    city.dispatchEvent(new Event('input'));
    dialog()!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    http.expectOne('/api/profiles/me').flush({ ...PROFILE, city: 'Antibes' });
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await settle();

    expect(root.textContent).toContain('Antibes');
    expect(dialog()).toBeNull();
  });

  it('/profil?modifier=1 (menu du compte) ouvre la Dialog, puis retire le paramètre', async () => {
    await open('/profil?modifier=1', (req) => req.flush(PROFILE));

    expect(dialog()).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/profil');
  });

  describe('#90 : mes morceaux, tels que les voient les autres', () => {
    const section = (root: HTMLElement) =>
      root.querySelector<HTMLElement>('[hlmTabsContent="morceaux"]');

    it('mes pistes membres dans le lecteur, avec « Gérer mes pistes »', async () => {
      const { root } = await open(
        '/profil',
        (req) => req.flush(PROFILE),
        (req) => req.flush({ ...EMPTY_PAGE, items: [SHARED], total: 1 }),
      );

      expect(section(root)?.querySelector('app-music-player')?.textContent).toContain(
        'Blues du dimanche',
      );
      expect(section(root)?.querySelector('a[href="/mes-pistes"]')?.textContent).toContain(
        'Gérer mes pistes',
      );
    });

    it('aucune piste ouverte : état vide, avec le lien vers « Mes pistes »', async () => {
      const { root } = await open('/profil', (req) => req.flush(PROFILE));

      expect(section(root)?.textContent).toContain('Aucun morceau ouvert aux membres');
      expect(section(root)?.querySelectorAll('a[href="/mes-pistes"]')).toHaveLength(1);
      const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
      expect(result.violations).toEqual([]);
    });

    it('profil absent : pas de section Morceaux, aucune requête de pistes', async () => {
      const { root } = await open('/profil', (req) =>
        req.flush(
          { error: { code: 'ProfileMissing', message: 'Profil absent' } },
          { status: 404, statusText: 'Not Found' },
        ),
      );

      expect(section(root)).toBeNull();
    });
  });
});
