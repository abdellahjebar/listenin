import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import type { Track } from '../../core/api/tracks-api';
import { MusicPlayer } from './music-player';
import { Playback } from './playback';
import { OTHER_TRACK, stubMedia, TRACK } from './audio.testing';

const THIRD: Track = { ...TRACK, id: '111111111111111111111111', title: 'Troisième', peaks: [0.5] };

@Component({
  imports: [MusicPlayer],
  template: `@if (shown()) {
    <app-music-player [tracks]="tracks" artist="Nina Simone" [initialId]="initialId()" />
  }`,
})
class Host {
  readonly tracks = [TRACK, OTHER_TRACK, THIRD];
  readonly shown = signal(true);
  readonly initialId = signal<string | null>(null);
}

describe('MusicPlayer (lecteur et liste de lecture)', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;
  let playback: Playback;

  beforeEach(async () => {
    stubMedia();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    playback = TestBed.inject(Playback);
    await fixture.whenStable();
  });

  afterEach(() => vi.restoreAllMocks());

  const button = (label: string | RegExp) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof label === 'string'
        ? b.getAttribute('aria-label') === label
        : label.test(b.getAttribute('aria-label') ?? ''),
    )!;
  const nowShowing = () => root.querySelector('p.font-medium')?.textContent?.trim();

  async function click(target: HTMLElement): Promise<void> {
    target.click();
    await fixture.whenStable();
  }

  it('montre la première piste, le musicien, le rôle et la liste', () => {
    expect(nowShowing()).toBe('Blues du dimanche');
    expect(root.textContent).toContain('Nina Simone · Piano');
    expect(root.textContent).toContain('0:00');
    expect(root.textContent).toContain('\u22122:16');
    expect(root.querySelectorAll('ol li')).toHaveLength(3);
    expect(root.querySelector('ol [aria-current="true"]')?.textContent).toContain(
      'Blues du dimanche',
    );
  });

  it('une piste venue d’une notification : choisie et entourée, sans lecture, jusqu’au prochain choix', async () => {
    fixture.componentInstance.initialId.set(THIRD.id);
    await fixture.whenStable();

    expect(nowShowing()).toBe('Troisième');
    const row = root.querySelector(`[data-track-id="${THIRD.id}"]`)!;
    expect(row.getAttribute('aria-current')).toBe('true');
    expect(row.classList).toContain('ring-highlight');
    expect(playback.status()).not.toBe('playing');

    await click(root.querySelector<HTMLButtonElement>('ol li button')!);
    expect(row.classList).not.toContain('ring-highlight');
  });

  it('lecture puis pause, bouton annoncé avec le titre', async () => {
    await click(button('Lire Blues du dimanche'));
    expect(playback.status()).toBe('playing');

    await click(button('Mettre en pause Blues du dimanche'));
    expect(playback.status()).toBe('paused');
  });

  it('morceau suivant et précédent', async () => {
    await click(button('Morceau suivant'));
    expect(nowShowing()).toBe('Nuit à Nice');

    await click(button('Morceau précédent'));
    expect(nowShowing()).toBe('Blues du dimanche');
  });

  it('un morceau de la liste se lance d’un clic', async () => {
    await click(root.querySelectorAll<HTMLButtonElement>('ol button')[2]!);

    expect(nowShowing()).toBe('Troisième');
    expect(playback.track()?.id).toBe(THIRD.id);
  });

  it('fin d’un morceau : le suivant s’enchaîne ; au dernier, la lecture s’arrête', async () => {
    await click(button('Lire Blues du dimanche'));
    playback.ended.update((n) => n + 1);
    await fixture.whenStable();
    expect(playback.track()?.id).toBe(OTHER_TRACK.id);

    await click(root.querySelectorAll<HTMLButtonElement>('ol button')[2]!);
    playback.ended.update((n) => n + 1);
    await fixture.whenStable();
    expect(playback.track()?.id).toBe(THIRD.id);
    expect(button('Morceau suivant').disabled).toBe(true);
  });

  it('répétition : toute la liste, puis ce morceau, puis désactivée', async () => {
    const repeat = () => button(/^Répét/);
    expect(repeat().getAttribute('aria-label')).toBe('Répétition désactivée');

    await click(repeat());
    expect(repeat().getAttribute('aria-label')).toBe('Répéter toute la liste');
    expect(repeat().getAttribute('aria-pressed')).toBe('true');

    await click(repeat());
    expect(repeat().getAttribute('aria-label')).toBe('Répéter ce morceau');
    expect(repeat().getAttribute('aria-pressed')).toBe('true');
    await click(button('Lire Blues du dimanche'));
    playback.ended.update((n) => n + 1);
    await fixture.whenStable();
    expect(playback.track()?.id).toBe(TRACK.id);

    await click(repeat());
    expect(repeat().getAttribute('aria-label')).toBe('Répétition désactivée');
  });

  it('lecture aléatoire : bouton à bascule annoncé', async () => {
    await click(button('Lecture aléatoire'));

    expect(button('Lecture aléatoire').getAttribute('aria-pressed')).toBe('true');
  });

  it('erreur de lecture : message annoncé', async () => {
    await click(button('Lire Blues du dimanche'));
    playback.status.set('error');
    await fixture.whenStable();

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Lecture impossible');
  });

  it('quitter la page arrête le son', async () => {
    await click(button('Lire Blues du dimanche'));

    fixture.componentInstance.shown.set(false);
    await fixture.whenStable();

    expect(playback.status()).toBe('paused');
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
