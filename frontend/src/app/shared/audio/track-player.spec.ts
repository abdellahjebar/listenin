import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { OTHER_TRACK, stubMedia, TRACK } from './audio.testing';
import { Playback } from './playback';
import { TrackPlayer } from './track-player';

describe('TrackPlayer (lecteur compact d’une piste)', () => {
  let fixture: ComponentFixture<TrackPlayer>;
  let root: HTMLElement;
  let playback: Playback;

  beforeEach(async () => {
    stubMedia();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({ imports: [TrackPlayer] }).compileComponents();
    fixture = TestBed.createComponent(TrackPlayer);
    fixture.componentRef.setInput('track', TRACK);
    root = fixture.nativeElement as HTMLElement;
    playback = TestBed.inject(Playback);
    await fixture.whenStable();
  });

  afterEach(() => vi.restoreAllMocks());

  const button = () => root.querySelector<HTMLButtonElement>('button')!;

  it('au repos : « Lire … » et la durée', () => {
    expect(button().getAttribute('aria-label')).toBe('Lire Blues du dimanche');
    expect(root.textContent).toContain('2:16');
  });

  it('lecture puis pause ; le temps écoulé s’affiche pendant la lecture', async () => {
    button().click();
    await fixture.whenStable();
    expect(playback.track()?.id).toBe(TRACK.id);
    expect(button().getAttribute('aria-label')).toBe('Mettre en pause Blues du dimanche');
    expect(root.textContent).toContain('0:00 / 2:16');

    button().click();
    await fixture.whenStable();
    expect(playback.status()).toBe('paused');
  });

  it('une autre piste lancée ailleurs : celle-ci revient au repos', async () => {
    button().click();
    await fixture.whenStable();

    await playback.play(OTHER_TRACK);
    await fixture.whenStable();

    expect(button().getAttribute('aria-label')).toBe('Lire Blues du dimanche');
  });
});
