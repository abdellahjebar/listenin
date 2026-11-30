import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { HomePage } from './home-page';

describe('HomePage (accueil des visiteurs)', () => {
  async function render() {
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('la promesse, puis créer un compte ou se connecter (en haut et dans le texte)', async () => {
    const root = await render();

    expect(root.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Écoutez d’abord. Jouez ensemble.',
    );
    expect(root.textContent).toContain('Le réseau professionnel des musiciens');
    expect(root.querySelectorAll('a[href="/inscription"]')).toHaveLength(2);
    expect(root.querySelectorAll('a[href="/connexion"]')).toHaveLength(2);
    expect(
      Array.from(root.querySelectorAll('ul[aria-label="Ce que propose ListenIn"] li')).map((li) =>
        li.querySelector('.font-semibold')?.textContent?.trim(),
      ),
    ).toEqual(['Écoutez avant d’écrire', 'Cherchez par instrument', 'Vos morceaux, vos règles']);
  });

  it('l’illustration : des musiciens fictifs, décoratifs, annoncés comme tels ; aucun témoignage', async () => {
    const root = await render();

    const illustration = root.querySelector('main > div[aria-hidden="true"]')!;
    expect(illustration.textContent).toContain('Camille Rey');
    expect(illustration.querySelectorAll('img')).toHaveLength(0);
    expect(root.querySelector('footer')?.textContent).toContain('exemples fictifs');
    expect(root.querySelector('blockquote')).toBeNull();
  });

  it('ACC-1 : aucune violation axe', async () => {
    const root = await render();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
