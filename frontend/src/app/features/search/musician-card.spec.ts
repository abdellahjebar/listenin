import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { MusicianCard } from './musician-card';

describe('MusicianCard (un musicien trouvé)', () => {
  it('nom vers le profil, ville, instruments et genres en libellés français', async () => {
    await TestBed.configureTestingModule({
      imports: [MusicianCard],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(MusicianCard);
    fixture.componentRef.setInput('musician', {
      memberId: '0123456789abcdef01234567',
      name: 'Jimi Leclerc',
      photoVersion: null,
      city: 'Nice',
      instruments: ['electric-guitar'],
      genres: ['blues'],
    });
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const link = root.querySelector('a')!;
    expect(link.textContent?.trim()).toBe('Jimi Leclerc');
    expect(link.getAttribute('href')).toBe('/musiciens/0123456789abcdef01234567');
    expect(root.textContent).toContain('Nice');
    expect(root.textContent).toContain('Guitare électrique');
    expect(root.textContent).toContain('Blues');
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
