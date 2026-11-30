import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FakeLiveEvents } from '../../features/messages/messages.testing';
import { LiveEvents } from '../live/live-events';
import { SessionStore } from '../session/session-store';
import { NotificationStore } from './notification-store';

const MEMBER = {
  id: '0123456789abcdef01234567',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  photoVersion: null,
};

describe('NotificationStore (badge des notifications, ADR 0019)', () => {
  let live: FakeLiveEvents;
  let http: HttpTestingController;

  beforeEach(() => {
    live = new FakeLiveEvents();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LiveEvents, useValue: live },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lit le nombre à la connexion et à chaque reconnexion du flux', async () => {
    TestBed.inject(SessionStore).signedIn(MEMBER);
    const store = TestBed.inject(NotificationStore);
    TestBed.tick();
    http.expectOne('/api/notifications/unseen').flush({ count: 4 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.unseen()).toBe(4);

    live.connectedAt.set(Date.now());
    TestBed.tick();
    http.expectOne('/api/notifications/unseen').flush({ count: 5 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.unseen()).toBe(5);
  });

  it('l’événement `notification` met le badge à jour ; une hausse fait relire les listes', () => {
    const store = TestBed.inject(NotificationStore);
    TestBed.tick();

    live.emit('notification', { unseen: 2 });
    expect(store.unseen()).toBe(2);
    expect(store.version()).toBe(1);
    live.emit('notification', { unseen: 1 });
    expect(store.unseen()).toBe(1);
    expect(store.version()).toBe(1);
  });

  it('marquer vu vide le badge tout de suite, et n’appelle l’API que s’il y a du nouveau', async () => {
    const store = TestBed.inject(NotificationStore);
    TestBed.tick();
    await store.markSeen();
    http.expectNone('/api/notifications/seen');

    live.emit('notification', { unseen: 3 });
    const done = store.markSeen();
    expect(store.unseen()).toBe(0);
    http.expectOne('/api/notifications/seen').flush(null, { status: 204, statusText: '' });
    await done;
  });
});
