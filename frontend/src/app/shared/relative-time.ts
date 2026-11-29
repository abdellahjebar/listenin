const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const absolute = new Intl.DateTimeFormat('fr', { dateStyle: 'long', timeStyle: 'short' });

/** « il y a 2 heures », « hier », « à l'instant » : depuis une date ISO, par rapport à `now`. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return 'à l’instant';
}

/** La date exacte, pour l'infobulle et les lecteurs d'écran : « 29 novembre 2026 à 14:05 ». */
export function exactDate(iso: string): string {
  return absolute.format(new Date(iso));
}
