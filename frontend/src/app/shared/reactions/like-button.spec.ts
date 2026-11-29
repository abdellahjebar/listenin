import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { TRACK } from '../audio/audio.testing';
import { LikeButton } from './like-button';

describe('LikeButton (« J’aime », story 14)', () => {
  let fixture: ComponentFixture<LikeButton>;
  let http: HttpTestingController;

  const button = () => (fixture.nativeElement as HTMLElement).querySelector('button')!;
  const likeUrl = `/api/tracks/${TRACK.id}/like`;

  async function render(likeCount: number, likedByMe: boolean): Promise<void> {
    fixture = TestBed.createComponent(LikeButton);
    fixture.componentRef.setInput('target', { ...TRACK, likeCount, likedByMe });
    await fixture.whenStable();
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LikeButton],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('état et nom accessibles : aria-pressed, la piste et le compteur', async () => {
    await render(12, false);

    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(button().getAttribute('aria-label')).toBe(`J'aime « ${TRACK.title} », 12`);
    expect(button().textContent?.trim()).toBe('12');
    const result = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });

  it('aimer : l’écran change aussitôt, puis PUT', async () => {
    await render(12, false);

    button().click();
    await fixture.whenStable();

    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(button().textContent?.trim()).toBe('13');
    const req = http.expectOne(likeUrl);
    expect(req.request.method).toBe('PUT');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(button().getAttribute('aria-pressed')).toBe('true');
  });

  it('retirer son like : DELETE, le compteur baisse', async () => {
    await render(1, true);

    button().click();
    await fixture.whenStable();

    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(button().textContent?.trim()).toBe('0');
    const req = http.expectOne(likeUrl);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
  });

  it('échec : retour à l’état précédent', async () => {
    await render(12, false);

    button().click();
    await fixture.whenStable();
    http.expectOne(likeUrl).flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(button().getAttribute('aria-pressed')).toBe('false');
    expect(button().textContent?.trim()).toBe('12');
  });

  it('un clic pendant l’appel est ignoré', async () => {
    await render(12, false);

    button().click();
    await fixture.whenStable();
    button().click();
    await fixture.whenStable();

    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(button().textContent?.trim()).toBe('13');
    http.expectOne(likeUrl).flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(button().hasAttribute('aria-busy')).toBe(false);
  });
});
