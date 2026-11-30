import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import type { TrackItem } from '../../core/api/tracks-api';
import { TRACK } from '../../shared/audio/audio.testing';
import { TrackPost } from './track-post';

const ITEM: TrackItem = {
  track: {
    ...TRACK,
    caption: 'Enregistré en live, je cherche un batteur !',
    credits: 'Basse : Max',
  },
  musician: {
    memberId: '76543210fedcba9876543210',
    name: 'Nina Simone',
    photoVersion: null,
    city: 'Nice',
    instruments: ['piano', 'lead-vocals'],
    genres: ['jazz'],
  },
};

describe('TrackPost (une piste présentée comme une publication)', () => {
  let fixture: ComponentFixture<TrackPost>;
  let root: HTMLElement;

  async function render(item: TrackItem): Promise<void> {
    fixture = TestBed.createComponent(TrackPost);
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('position', 3);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [TrackPost],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('article du fil : titre, légende, position', async () => {
    await render(ITEM);

    expect(root.getAttribute('role')).toBe('article');
    expect(root.getAttribute('aria-posinset')).toBe('3');
    expect(root.getAttribute('aria-setsize')).toBe('-1');
    expect(root.querySelector(`#${root.getAttribute('aria-labelledby')}`)?.textContent).toBe(
      'Blues du dimanche',
    );
    expect(root.querySelector(`#${root.getAttribute('aria-describedby')}`)?.textContent).toContain(
      'je cherche un batteur',
    );
  });

  it('le musicien mène à son profil ; rôle, date exacte au survol, crédits', async () => {
    await render(ITEM);

    const links = Array.from(root.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
    expect(links.every((href) => href === '/musiciens/76543210fedcba9876543210')).toBe(true);
    expect(root.querySelector('a[hlmHoverCardTrigger]')?.textContent).toBe('Nina Simone');
    expect(root.textContent).toContain('Piano');
    const time = root.querySelector('time')!;
    expect(time.getAttribute('datetime')).toBe(TRACK.createdAt);
    expect(time.getAttribute('title')).toContain('2026');
    expect(root.textContent).toContain('Crédits : Basse : Max');
  });

  it('sans légende ni crédits : rien d’affiché pour eux ; musicien sans nom : « Membre ListenIn »', async () => {
    await render({
      track: { ...TRACK, caption: '', credits: '' },
      musician: { ...ITEM.musician, name: '' },
    });

    expect(root.hasAttribute('aria-describedby')).toBe(false);
    expect(root.textContent).not.toContain('Crédits');
    expect(root.textContent).toContain('Membre ListenIn');
  });

  it('un seul arrêt au clavier vers le profil : l’avatar est hors du parcours', async () => {
    await render(ITEM);

    const avatarLink = root.querySelector('a[aria-hidden="true"]')!;
    expect(avatarLink.getAttribute('tabindex')).toBe('-1');
  });

  it('rangée d’actions : « J’aime » avec le compteur de la piste (story 14)', async () => {
    await render({ ...ITEM, track: { ...ITEM.track, likeCount: 4, likedByMe: true } });

    const like = root.querySelector('app-like-button button')!;
    expect(like.getAttribute('aria-pressed')).toBe('true');
    expect(like.textContent?.trim()).toBe('4');
  });

  it('« Commentaires » déplie le fil sous la publication, le curseur dans le champ (story 15)', async () => {
    await render({ ...ITEM, track: { ...ITEM.track, commentCount: 2 } });
    const toggle = root.querySelector<HTMLButtonElement>('[aria-controls^="post-comments-"]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent?.trim()).toBe('2');

    toggle.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === `/api/tracks/${ITEM.track.id}/comments`)
      .flush({ items: [], nextCursor: null });
    expect(root.querySelector('app-comment-thread')).not.toBeNull();
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
  });

  it('ACC-1 : aucune violation axe', async () => {
    await render(ITEM);
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
