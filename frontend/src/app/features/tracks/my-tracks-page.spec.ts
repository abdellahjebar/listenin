import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import type { Track } from '../../core/api/tracks-api';
import { SessionStore } from '../../core/session/session-store';
import { Playback } from '../../shared/audio/playback';
import MyTracksPage from './my-tracks-page';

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
const PAGE = { items: [] as Track[], page: 1, pageSize: 50, total: 0 };

describe('MyTracksPage (« Mes pistes », story 7)', () => {
  let fixture: ComponentFixture<MyTracksPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [MyTracksPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    TestBed.inject(SessionStore).signedIn({
      id: TRACK.memberId,
      name: 'Max Roach',
      email: 'max@example.com',
      photoVersion: null,
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MyTracksPage);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    document.body
      .querySelectorAll('hlm-dialog-content, hlm-alert-dialog-content, hlm-dropdown-menu')
      .forEach((el) => el.remove());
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
    // Story 14 : on voit qui aime ses pistes, et l'on peut aimer la sienne (ADR 0014).
    expect(root.querySelector('app-like-button [aria-pressed]')).not.toBeNull();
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

  describe('gérer une piste (stories 7, 8)', () => {
    const SHARED: Track = {
      ...TRACK,
      id: 'fedcbafedcbafedcbafedcba',
      title: 'Nuit à Nice',
      visibility: 'members',
    };

    beforeEach(async () => {
      await answer((req) => req.flush({ ...PAGE, items: [TRACK, SHARED], total: 2 }));
    });

    async function settle(): Promise<void> {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
      await fixture.whenStable();
    }

    async function menuItem(title: string, item: string): Promise<HTMLButtonElement> {
      root.querySelector<HTMLButtonElement>(`button[aria-label="Actions pour ${title}"]`)!.click();
      await settle();
      return Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('hlm-dropdown-menu button'),
      ).find((b) => b.textContent?.includes(item))!;
    }

    const badges = () =>
      Array.from(root.querySelectorAll('ol [hlmBadge]')).map((b) => b.textContent?.trim());

    it('chaque ligne : sa visibilité, et un menu d’actions nommé pour les lecteurs d’écran', () => {
      expect(badges()).toEqual(['Privée', 'Membres']);
      expect(
        root.querySelector('button[aria-label="Actions pour Blues du dimanche"]'),
      ).not.toBeNull();
    });

    it('A12 : ouvrir aux membres, puis rendre privée', async () => {
      (await menuItem('Blues du dimanche', 'Ouvrir aux membres')).click();
      const open = http.expectOne(`/api/tracks/${TRACK.id}`);
      expect(open.request.body).toEqual({ visibility: 'members' });
      open.flush({ ...TRACK, visibility: 'members' });
      await settle();
      expect(badges()).toEqual(['Membres', 'Membres']);

      (await menuItem('Blues du dimanche', 'Rendre privée')).click();
      http.expectOne(`/api/tracks/${TRACK.id}`).flush({ ...TRACK, visibility: 'private' });
      await settle();
      expect(badges()).toEqual(['Privée', 'Membres']);
    });

    it('A10 : modifier ouvre la Dialog préremplie ; enregistrée, la ligne change', async () => {
      (await menuItem('Nuit à Nice', 'Modifier')).click();
      await settle();
      const dialog = document.body.querySelector('hlm-dialog-content')!;
      const title = dialog.querySelector<HTMLInputElement>('#track-edit-title')!;
      expect(title.value).toBe('Nuit à Nice');

      title.value = 'Nuit à Antibes';
      title.dispatchEvent(new Event('input'));
      dialog.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      http.expectOne(`/api/tracks/${SHARED.id}`).flush({ ...SHARED, title: 'Nuit à Antibes' });
      await settle();

      expect(root.querySelector('ol')!.textContent).toContain('Nuit à Antibes');
    });

    it('A11 : supprimer demande confirmation ; Annuler ne supprime rien', async () => {
      (await menuItem('Blues du dimanche', 'Supprimer')).click();
      await settle();
      const confirm = document.body.querySelector('hlm-alert-dialog-content')!;
      expect(confirm.textContent).toContain('Supprimer « Blues du dimanche » ?');

      Array.from(confirm.querySelectorAll('button'))
        .find((b) => b.textContent?.trim() === 'Annuler')!
        .click();
      await settle();

      http.expectNone(`/api/tracks/${TRACK.id}`);
      expect(badges()).toHaveLength(2);
    });

    it('A11 : confirmée, la piste disparaît ; si elle jouait, le son s’arrête', async () => {
      const playback = TestBed.inject(Playback);
      playback.track.set(TRACK);
      const pause = vi.spyOn(playback, 'pause');

      (await menuItem('Blues du dimanche', 'Supprimer')).click();
      await settle();
      Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('hlm-alert-dialog-content button'),
      )
        .find((b) => b.textContent?.trim() === 'Supprimer')!
        .click();
      const req = http.expectOne(`/api/tracks/${TRACK.id}`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      await settle();

      expect(root.querySelector('ol')!.textContent).not.toContain('Blues du dimanche');
      expect(pause).toHaveBeenCalled();
    });

    it('piste supprimée ailleurs (404) : retirée de la liste', async () => {
      (await menuItem('Nuit à Nice', 'Rendre privée')).click();
      http
        .expectOne(`/api/tracks/${SHARED.id}`)
        .flush(
          { error: { code: 'NotFound', message: 'Ressource inconnue' } },
          { status: 404, statusText: 'Not Found' },
        );
      await settle();

      expect(badges()).toEqual(['Privée']);
    });

    it('ACC-1 : aucune violation axe avec les actions', async () => {
      const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

      expect(result.violations).toEqual([]);
    });
  });
});
