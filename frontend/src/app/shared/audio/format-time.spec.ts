import { formatRemaining, formatTime, speakTime } from './format-time';

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [5.9, '0:05'],
    [65, '1:05'],
    [600, '10:00'],
    [3723, '1:02:03'],
    [-3, '0:00'],
    [Number.NaN, '0:00'],
  ])('%s s → %s', (seconds, expected) => {
    expect(formatTime(seconds)).toBe(expected);
  });

  it('temps restant précédé du vrai signe moins', () => {
    expect(formatRemaining(7)).toBe('−0:07');
  });

  it('lecteurs d’écran : minutes et secondes en clair', () => {
    expect(speakTime(65)).toBe('1 min 05 s');
    expect(speakTime(45)).toBe('45 s');
  });
});
