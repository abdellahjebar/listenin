import type { Track } from '../../core/api/tracks-api';

/** Données et doublures partagées par les tests du lecteur (aucun test ici). */
export const TRACK: Track = {
  id: 'abcdefabcdefabcdefabcdef',
  memberId: '0123456789abcdef01234567',
  title: 'Blues du dimanche',
  role: 'piano',
  credits: '',
  caption: '',
  visibility: 'members',
  durationSeconds: 136,
  peaks: null,
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  createdAt: '2026-11-29T10:00:00.000Z',
};
export const OTHER_TRACK: Track = {
  ...TRACK,
  id: 'fedcbafedcbafedcbafedcba',
  title: 'Nuit à Nice',
};

/**
 * jsdom ne lit pas l'audio : play et pause sont simulés, avec leurs événements. Renvoie la
 * dernière balise audio utilisée.
 */
export function stubMedia(): { element: HTMLAudioElement | null } {
  const seen: { element: HTMLAudioElement | null } = { element: null };
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    seen.element = this as HTMLAudioElement;
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('pause'));
  });
  return seen;
}
