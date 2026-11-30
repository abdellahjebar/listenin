import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Profile } from '../../core/api/profiles-api';
import { ProfileCard } from './profile-card';

const PROFILE: Profile = {
  memberId: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  photoVersion: null,
  instruments: ['electric-guitar', 'bass-guitar'],
  genres: ['blues'],
  city: 'Nice',
  bio: 'Guitariste blues.',
  contact: 'https://instagram.com/ada.guitar',
  joinedAt: '2026-11-02T10:00:00.000Z',
};

let http: HttpTestingController;

/** La fiche, avec ses chiffres servis par un faux serveur. */
async function render(profile: Profile, stats = { tracks: 12, posts: 1, likesReceived: 1280 }) {
  const fixture = TestBed.createComponent(ProfileCard);
  fixture.componentRef.setInput('profile', profile);
  await fixture.whenStable();
  http.expectOne(`/api/profiles/${profile.memberId}/stats`).flush(stats);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ProfileCard (fiche d’un profil, #137)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('bandeau, initiales, nom, instruments principaux, présentation, ville et date d’arrivée', async () => {
    const root = await render(PROFILE);

    expect(root.querySelector('app-profile-banner')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('[hlmAvatarFallback]')?.textContent?.trim()).toBe('AL');
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Ada Lovelace');
    expect(root.querySelector('h1 + p')?.textContent).toContain('Guitare électrique · Basse');
    expect(root.textContent).toContain('Guitariste blues.');
    expect(root.textContent).toContain('Nice');
    expect(root.textContent).toContain('Membre depuis novembre 2026');
  });

  it('chiffres : morceaux, publications, j’aime reçus, au singulier si besoin', async () => {
    const root = await render(PROFILE);

    const stats = root
      .querySelector('ul[aria-label="Chiffres"]')!
      .textContent!.replace(/\s+/g, ' ');
    expect(stats).toContain('12 morceaux');
    expect(stats).toContain('1 publication');
    expect(stats).toContain('1 280 j’aime reçus');
  });

  it('instruments et genres en deux groupes nommés', async () => {
    const root = await render(PROFILE);

    expect(
      root.querySelector('section[aria-labelledby="profile-instruments"]')!.textContent,
    ).toContain('Basse');
    expect(root.querySelector('section[aria-labelledby="profile-genres"]')!.textContent).toContain(
      'Blues',
    );
  });

  it('contact https : nouvel onglet, sans transmettre la page d’origine', async () => {
    const link = (await render(PROFILE)).querySelector('a')!;

    expect(link.getAttribute('href')).toBe('https://instagram.com/ada.guitar');
    expect(link.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Contact : instagram.com/ada.guitar',
    );
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('contact e-mail : lien mailto ; sans contact ni listes : ni lien ni étiquettes', async () => {
    const mail = await render({ ...PROFILE, contact: 'ada@example.com' });
    expect(mail.querySelector('a')!.getAttribute('href')).toBe('mailto:ada@example.com');
    expect(mail.querySelector('a')!.hasAttribute('target')).toBe(false);

    const bare = await render({ ...PROFILE, instruments: [], genres: [], bio: '', contact: null });
    expect(bare.querySelector('a')).toBeNull();
    expect(bare.querySelector('[hlmBadge]')).toBeNull();
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(await render(PROFILE), {
      rules: { 'color-contrast': { enabled: false } },
    });

    expect(result.violations).toEqual([]);
  });
});
