import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Logo } from './logo';

@Component({
  imports: [Logo],
  template: `<app-logo /><app-logo label="ListenIn" />`,
})
class TwoLogos {}

describe('Logo (symbole « Li », ADR 0017)', () => {
  it('décoratif par défaut, porteur de sens avec un nom ; chaque logo a son propre masque', async () => {
    const fixture = TestBed.createComponent(TwoLogos);
    await fixture.whenStable();
    const [decorative, named] = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('svg'),
    );

    expect(decorative!.getAttribute('aria-hidden')).toBe('true');
    expect(named!.getAttribute('role')).toBe('img');
    expect(named!.getAttribute('aria-label')).toBe('ListenIn');
    const ids = [decorative!, named!].map((svg) => svg.querySelector('mask')!.id);
    expect(new Set(ids).size).toBe(2);
    expect(decorative!.querySelector('[mask]')!.getAttribute('mask')).toBe(`url(#${ids[0]})`);
  });
});
