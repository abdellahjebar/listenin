import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { PageLinks, visiblePages } from './page-links';

@Component({
  imports: [PageLinks],
  template: `<app-page-links [page]="page()" [total]="total()" [pageSize]="20" />`,
})
class Host {
  readonly page = signal(3);
  readonly total = signal(200);
}

describe('visiblePages', () => {
  it.each([
    [1, 1, [1]],
    [1, 3, [1, 2, 3]],
    [5, 10, [1, '…', 4, 5, 6, '…', 10]],
    [2, 10, [1, 2, 3, '…', 10]],
    [10, 10, [1, '…', 9, 10]],
  ])('page %s sur %s', (current, last, expected) => {
    expect(visiblePages(current, last)).toEqual(expected);
  });
});

describe('PageLinks (pagination par liens)', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('de vrais liens vers chaque page, la page en cours marquée', () => {
    const links = Array.from(root.querySelectorAll('a'));
    const page2 = links.find((a) => a.getAttribute('aria-label') === 'Page 2')!;

    expect(page2.getAttribute('href')).toBe('/?page=2');
    expect(root.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('3');
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Pagination des résultats');
    expect(root.textContent).toContain('Précédente');
    expect(root.textContent).toContain('Suivante');
  });

  it('une seule page : rien n’est affiché', async () => {
    fixture.componentInstance.total.set(12);
    fixture.componentInstance.page.set(1);
    await fixture.whenStable();

    expect(root.querySelector('nav')).toBeNull();
  });

  it('ACC-1 : aucune violation axe', async () => {
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });

    expect(result.violations).toEqual([]);
  });
});
