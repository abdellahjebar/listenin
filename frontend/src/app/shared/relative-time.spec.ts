import { exactDate, timeAgo } from './relative-time';

const NOW = new Date('2026-11-29T14:00:00Z');
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe('timeAgo (date relative en français)', () => {
  it.each([
    [10, 'à l’instant'],
    [5 * 60, 'il y a 5 minutes'],
    [2 * 3600, 'il y a 2 heures'],
    [24 * 3600, 'hier'],
    [3 * 24 * 3600, 'il y a 3 jours'],
    [14 * 24 * 3600, 'il y a 2 semaines'],
    [400 * 24 * 3600, 'l’année dernière'],
  ])('%s s → %s', (seconds, expected) => {
    expect(timeAgo(ago(seconds), NOW).replace(/'/g, '’')).toBe(expected);
  });

  it('date exacte, pour l’infobulle', () => {
    expect(exactDate('2026-11-29T14:05:00Z')).toContain('29 novembre 2026');
  });
});
