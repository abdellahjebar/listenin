import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TRACK } from '../audio/audio.testing';
import { CommentsDialogButton } from './comments-dialog-button';

describe('CommentsDialogButton (commentaires depuis une ligne du lecteur)', () => {
  let fixture: ComponentFixture<CommentsDialogButton>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommentsDialogButton],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CommentsDialogButton);
    fixture.componentRef.setInput('track', { ...TRACK, commentCount: 3 });
    await fixture.whenStable();
  });

  it('le compteur et un nom accessible ; ouvre la boîte avec le fil, qui suit le compteur', async () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe(`Commentaires « ${TRACK.title} », 3`);

    button.click();
    await settle();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url === `/api/tracks/${TRACK.id}/comments`)
      .flush({ items: [], nextCursor: null });
    await settle();

    const dialog = document.body.querySelector('hlm-dialog-content')!;
    expect(dialog.textContent).toContain('Commentaires');
    expect(dialog.querySelector('app-comment-thread')).not.toBeNull();
    http.verify();
  });
});
