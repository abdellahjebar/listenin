import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { MemberTracks } from './member-tracks';
import { OTHER_TRACK, TRACK } from './audio.testing';

const PAGE = { items: [TRACK, OTHER_TRACK], page: 1, pageSize: 50, total: 2 };

@Component({
  imports: [MemberTracks],
  template: `
    <app-member-tracks
      artist="Nina Simone"
      [memberId]="memberId()"
      [emptyAction]="withAction() ? action : null"
      (loaded)="counts.push($event)"
    />
    <ng-template #action><a href="/mes-pistes">Gérer mes pistes</a></ng-template>
  `,
})
class Host {
  readonly memberId = signal('0123456789abcdef01234567');
  readonly withAction = signal(false);
  readonly counts: number[] = [];
}

describe('MemberTracks (pistes membres d’un musicien)', () => {
  let fixture: ComponentFixture<Host>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    http = TestBed.inject(HttpTestingController);
    root = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function answer(
    memberId: string,
    flush: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ) {
    const req = http.expectOne((r) => r.url === `/api/profiles/${memberId}/tracks`);
    expect(req.request.params.get('pageSize')).toBe('50');
    flush(req);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('chargement, puis ses pistes dans le lecteur ; le nombre est signalé', async () => {
    expect(root.querySelector('[aria-label="Chargement des morceaux"]')).not.toBeNull();

    await answer('0123456789abcdef01234567', (req) => req.flush(PAGE));

    expect(root.querySelector('app-music-player')?.textContent).toContain('Nina Simone');
    expect(fixture.componentInstance.counts).toEqual([2]);
    // Story 14 : chaque ligne propose « J'aime ».
    expect(root.querySelectorAll('app-like-button [aria-pressed]')).toHaveLength(2);
  });

  it('aucune piste : état vide, sans action par défaut', async () => {
    await answer('0123456789abcdef01234567', (req) => req.flush({ ...PAGE, items: [], total: 0 }));

    expect(root.textContent).toContain("Aucun morceau partagé pour l'instant");
    expect(root.querySelector('a')).toBeNull();
    const result = await axe.run(root, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it('aucune piste, avec une action fournie : elle s’affiche', async () => {
    fixture.componentInstance.withAction.set(true);
    await answer('0123456789abcdef01234567', (req) => req.flush({ ...PAGE, items: [], total: 0 }));

    expect(root.querySelector('a[href="/mes-pistes"]')?.textContent).toBe('Gérer mes pistes');
  });

  it('erreur : message annoncé', async () => {
    await answer('0123456789abcdef01234567', (req) =>
      req.flush(null, { status: 500, statusText: 'Server Error' }),
    );

    expect(root.querySelector('[role="alert"]')?.textContent).toContain('pas pu être chargés');
  });

  it('autre musicien : ses pistes sont rechargées', async () => {
    await answer('0123456789abcdef01234567', (req) => req.flush(PAGE));

    fixture.componentInstance.memberId.set('76543210fedcba9876543210');
    await fixture.whenStable();
    await answer('76543210fedcba9876543210', (req) =>
      req.flush({ ...PAGE, items: [OTHER_TRACK], total: 1 }),
    );

    expect(fixture.componentInstance.counts).toEqual([2, 1]);
  });
});
