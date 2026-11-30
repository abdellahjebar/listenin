import { TestBed } from '@angular/core/testing';
import { SessionsApi } from '../api/sessions-api';
import { SessionStore } from '../session/session-store';
import { EVENT_SOURCE_FACTORY, LiveEvents, REOPEN_DELAY_MS } from './live-events';

/** Un faux EventSource : on y déclenche des événements à la main. */
class FakeEventSource {
  readyState = 0;
  closed = false;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, ((event: MessageEvent) => void)[]>();

  constructor(readonly url: string) {}

  addEventListener(name: string, listener: (event: MessageEvent) => void): void {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }

  close(): void {
    this.closed = true;
    this.readyState = 2;
  }

  emit(name: string, data: unknown): void {
    for (const listener of this.listeners.get(name) ?? []) {
      listener(new MessageEvent(name, { data: JSON.stringify(data) }));
    }
  }

  fail(readyState: 0 | 2): void {
    this.readyState = readyState;
    this.onerror?.();
  }
}

const MEMBER = {
  id: '0123456789abcdef01234567',
  name: 'Ada',
  email: 'ada@example.com',
  photoVersion: null,
};

describe('LiveEvents (flux d’événements en direct, ADR 0015)', () => {
  let sources: FakeEventSource[];
  let session: SessionStore;
  let live: LiveEvents;

  const latest = () => sources.at(-1)!;

  beforeEach(() => {
    sources = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (url: string) => {
            const source = new FakeEventSource(url);
            sources.push(source);
            return source as unknown as EventSource;
          },
        },
      ],
    });
    session = TestBed.inject(SessionStore);
    live = TestBed.inject(LiveEvents);
    TestBed.tick();
  });

  afterEach(() => vi.useRealTimers());

  it('visiteur : aucun flux', () => {
    expect(sources).toHaveLength(0);
    expect(live.status()).toBe('closed');
  });

  it('connexion : un seul flux, sur /api/events ; « ready » le dit ouvert', () => {
    session.signedIn(MEMBER);
    TestBed.tick();

    expect(sources).toHaveLength(1);
    expect(latest().url).toBe('/api/events');
    expect(live.status()).toBe('connecting');

    latest().emit('ready', { memberId: MEMBER.id });
    expect(live.status()).toBe('open');
    expect(live.connectedAt()).not.toBeNull();
  });

  it('abonnement : le gestionnaire reçoit les données ; désabonné, plus rien', () => {
    const received: unknown[] = [];
    const off = live.on('ready', (data) => received.push(data));
    session.signedIn(MEMBER);
    TestBed.tick();

    latest().emit('ready', { memberId: MEMBER.id });
    off();
    latest().emit('ready', { memberId: 'autre' });

    expect(received).toEqual([{ memberId: MEMBER.id }]);
  });

  it('coupure : le navigateur se reconnecte seul ; un nouveau « ready » change connectedAt', () => {
    vi.useFakeTimers();
    session.signedIn(MEMBER);
    TestBed.tick();
    latest().emit('ready', { memberId: MEMBER.id });
    const first = live.connectedAt();

    latest().fail(0);
    expect(live.status()).toBe('connecting');
    vi.advanceTimersByTime(10);
    latest().emit('ready', { memberId: MEMBER.id });

    expect(sources).toHaveLength(1);
    expect(live.connectedAt()).toBeGreaterThan(first!);
  });

  it('abandon du navigateur (401, 429…) : nouvel essai 30 secondes plus tard', () => {
    vi.useFakeTimers();
    session.signedIn(MEMBER);
    TestBed.tick();

    latest().fail(2);
    expect(live.status()).toBe('closed');
    vi.advanceTimersByTime(REOPEN_DELAY_MS - 1);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);

    expect(sources).toHaveLength(2);
    expect(live.status()).toBe('connecting');
  });

  it('déconnexion : le flux se ferme, aucun nouvel essai', async () => {
    vi.useFakeTimers();
    session.signedIn(MEMBER);
    TestBed.tick();
    const source = latest();
    source.fail(2);

    vi.spyOn(TestBed.inject(SessionsApi), 'logOut').mockResolvedValue();
    await session.signOut();
    TestBed.tick();
    vi.advanceTimersByTime(REOPEN_DELAY_MS);

    expect(source.closed).toBe(true);
    expect(sources).toHaveLength(1);
    expect(live.status()).toBe('closed');
    expect(live.connectedAt()).toBeNull();
  });
});
