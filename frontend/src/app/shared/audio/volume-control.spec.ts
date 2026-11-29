import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { VolumeControl } from './volume-control';

@Component({
  imports: [VolumeControl],
  template: `<app-volume-control
    [volume]="volume()"
    [muted]="muted()"
    (volumeChange)="volume.set($event)"
    (mutedChange)="muted.set($event)"
  />`,
})
class Host {
  readonly volume = signal(0.25);
  readonly muted = signal(false);
}

describe('VolumeControl (muet et volume)', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  const muteButton = () => root.querySelector<HTMLButtonElement>('button')!;
  const thumb = () => root.querySelector<HTMLElement>('[role="slider"]')!;

  it('position perceptuelle : un volume de 25 % se place à mi-course', () => {
    expect(thumb().getAttribute('aria-label')).toBe('Volume');
    expect(thumb().getAttribute('aria-valuenow')).toBe('50');
    expect(root.textContent).toContain('50 %');
  });

  it('couper puis rétablir le son, bouton à bascule annoncé', async () => {
    expect(muteButton().getAttribute('aria-label')).toBe('Couper le son');

    muteButton().click();
    await fixture.whenStable();

    expect(fixture.componentInstance.muted()).toBe(true);
    expect(muteButton().getAttribute('aria-label')).toBe('Rétablir le son');
    expect(muteButton().getAttribute('aria-pressed')).toBe('true');
  });

  it('au clavier, le curseur change le volume selon la courbe', async () => {
    thumb().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await fixture.whenStable();

    // Position 55 % → volume 0,55² ≈ 0,3025.
    expect(fixture.componentInstance.volume()).toBeCloseTo(0.3025, 4);
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(root);

    expect(result.violations).toEqual([]);
  });
});
