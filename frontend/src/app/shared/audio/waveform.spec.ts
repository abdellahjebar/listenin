import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { resamplePeaks, Waveform } from './waveform';

@Component({
  imports: [Waveform],
  template: `<app-waveform
    label="Position dans Blues"
    [peaks]="peaks()"
    [duration]="200"
    [currentTime]="time()"
    [disabled]="disabled()"
    (seek)="sought.push($event)"
  />`,
})
class Host {
  readonly peaks = signal<number[] | null>([0.1, 0.5, 1, 0.2]);
  readonly time = signal(65);
  readonly disabled = signal(false);
  readonly sought: number[] = [];
}

describe('Waveform (onde et curseur de position)', () => {
  let fixture: ComponentFixture<Host>;
  let slider: HTMLElement;

  beforeEach(async () => {
    // jsdom n'a pas de canvas : le dessin est vérifié dans le navigateur.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    slider = (fixture.nativeElement as HTMLElement).querySelector('app-waveform')!;
  });

  afterEach(() => vi.restoreAllMocks());

  const press = (key: string, shiftKey = false) =>
    slider.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));

  it('curseur accessible : nom, bornes, position annoncée en clair', () => {
    expect(slider.getAttribute('role')).toBe('slider');
    expect(slider.getAttribute('aria-label')).toBe('Position dans Blues');
    expect(slider.getAttribute('aria-valuemax')).toBe('200');
    expect(slider.getAttribute('aria-valuenow')).toBe('65');
    expect(slider.getAttribute('aria-valuetext')).toBe('1 min 05 s sur 3 min 20 s');
    expect(slider.getAttribute('tabindex')).toBe('0');
  });

  it('ACC-2 : flèches 5 s, Maj 15 s, Début et Fin, bornés à la durée', () => {
    press('ArrowRight');
    press('ArrowLeft', true);
    press('Home');
    press('End');
    press('PageUp');

    expect(fixture.componentInstance.sought).toEqual([70, 50, 0, 200, 80]);
  });

  it('désactivé : hors du parcours au clavier, aucune action', async () => {
    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();

    press('ArrowRight');

    expect(slider.getAttribute('tabindex')).toBe('-1');
    expect(fixture.componentInstance.sought).toEqual([]);
  });

  it('un clic place la lecture à cet endroit de l’onde', () => {
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 400,
    } as DOMRect);

    slider.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, button: 0 }));

    expect(fixture.componentInstance.sought).toEqual([50]);
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(fixture.nativeElement as HTMLElement);

    expect(result.violations).toEqual([]);
  });
});

describe('resamplePeaks', () => {
  it('garde le plus fort de chaque tranche', () => {
    expect(resamplePeaks([0.1, 0.9, 0.3, 0.4, 0.2, 0.8], 3)).toEqual([0.9, 0.4, 0.8]);
  });

  it('plus de barres que de pics : chaque pic se répète', () => {
    expect(resamplePeaks([0.2, 0.6], 4)).toEqual([0.2, 0.2, 0.6, 0.6]);
  });

  it('aucun pic ou aucune barre : rien', () => {
    expect(resamplePeaks([], 10)).toEqual([]);
    expect(resamplePeaks([0.5], 0)).toEqual([]);
  });
});
