import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { PhotoEditor } from './photo-editor';

const MEMBER = 'a'.repeat(24);

describe('PhotoEditor (photo de profil, story 19)', () => {
  let fixture: ComponentFixture<PhotoEditor>;
  let root: HTMLElement;
  let http: HttpTestingController;

  async function render(photoVersion: string | null = null) {
    await TestBed.configureTestingModule({
      imports: [PhotoEditor],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(PhotoEditor);
    fixture.componentRef.setInput('memberId', MEMBER);
    fixture.componentRef.setInput('name', 'Ada Lovelace');
    fixture.componentRef.setInput('photoVersion', photoVersion);
    root = fixture.nativeElement as HTMLElement;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.includes(label))!;

  async function choose(file: File): Promise<void> {
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  }

  it('sans photo choisie : l’avatar actuel, les formats admis, Enregistrer inactif', async () => {
    await render();

    expect(root.querySelector('input[type="file"]')!.getAttribute('accept')).toBe(
      'image/jpeg,image/png,image/webp,image/heic,image/heif',
    );
    expect(root.textContent).toContain('JPEG, PNG ou WebP, 8 Mo au plus');
    expect(button('Choisir une photo')).toBeTruthy();
    expect(button('Enregistrer').disabled).toBe(true);
    expect(button('Retirer la photo')).toBeUndefined();
  });

  it('un GIF ou un fichier de plus de 8 Mo : refusé tout de suite, avec un message clair', async () => {
    await render();

    await choose(new File(['GIF89a'], 'anim.gif', { type: 'image/gif' }));
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('JPEG, PNG ou WebP');

    const heavy = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'grosse.jpg', {
      type: 'image/jpeg',
    });
    await choose(heavy);
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('8 Mo au plus');
    expect(root.querySelector('image-cropper')).toBeNull();
  });

  it('retirer sa photo : une confirmation, puis DELETE, et la photo devient null', async () => {
    await render('v'.repeat(16));
    const saved: (string | null)[] = [];
    fixture.componentInstance.saved.subscribe((version) => saved.push(version));

    button('Retirer la photo').click();
    await fixture.whenStable();
    expect(root.textContent).toContain('Vos initiales la remplaceront');
    button('Garder').click();
    await fixture.whenStable();
    expect(root.textContent).not.toContain('Vos initiales la remplaceront');

    button('Retirer la photo').click();
    await fixture.whenStable();
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Retirer')!
      .click();
    http
      .expectOne((req) => req.method === 'DELETE' && req.url === '/api/profiles/me/photo')
      .flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));

    expect(saved).toEqual([null]);
  });

  it('ACC-1 : aucune violation axe', async () => {
    await render('v'.repeat(16));
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
