import { TestBed } from '@angular/core/testing';
import { Playback } from './playback';
import { OTHER_TRACK, stubMedia, TRACK } from './audio.testing';

describe('Playback (lecture audio de l’application)', () => {
  let playback: Playback;
  let media: { element: HTMLAudioElement | null };

  beforeEach(() => {
    media = stubMedia();
    playback = TestBed.inject(Playback);
  });

  afterEach(() => vi.restoreAllMocks());

  it('lit la piste demandée depuis l’API, sans rien précharger', async () => {
    await playback.play(TRACK);

    expect(media.element?.getAttribute('src')).toBe(`/api/tracks/${TRACK.id}/audio`);
    expect(media.element?.preload).toBe('none');
    expect(playback.track()).toEqual(TRACK);
    expect(playback.status()).toBe('playing');
  });

  it('une seule piste à la fois : la suivante remplace la précédente', async () => {
    await playback.play(TRACK);
    await playback.play(OTHER_TRACK);

    expect(media.element?.getAttribute('src')).toBe(`/api/tracks/${OTHER_TRACK.id}/audio`);
    expect(playback.isCurrent(TRACK)).toBe(false);
  });

  it('bascule lecture et pause sur la même piste', async () => {
    await playback.toggle(TRACK);
    expect(playback.status()).toBe('playing');

    await playback.toggle(TRACK);
    expect(playback.status()).toBe('paused');
  });

  it('se déplace dans la piste, borné entre 0 et sa durée', async () => {
    await playback.play(TRACK);

    playback.seek(500);
    expect(playback.currentTime()).toBe(136);
    playback.seek(-4);
    expect(playback.currentTime()).toBe(0);
  });

  it('fin de piste : signalée, pour enchaîner la suivante', async () => {
    await playback.play(TRACK);

    media.element!.dispatchEvent(new Event('ended'));

    expect(playback.status()).toBe('ended');
    expect(playback.ended()).toBe(1);
  });

  it('erreur de lecture : état error', async () => {
    await playback.play(TRACK);

    media.element!.dispatchEvent(new Event('error'));

    expect(playback.status()).toBe('error');
  });

  it('volume borné ; le remonter rétablit le son coupé', async () => {
    await playback.play(TRACK);
    playback.setMuted(true);

    playback.setVolume(1.4);

    expect(playback.volume()).toBe(1);
    expect(playback.muted()).toBe(false);
    expect(media.element?.muted).toBe(false);
  });
});
