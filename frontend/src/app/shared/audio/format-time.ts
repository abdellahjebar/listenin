/** « 3:05 », ou « 1:02:03 » au-delà d'une heure. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

/** Temps restant, précédé du vrai signe moins (U+2212) : « −0:07 ». */
export function formatRemaining(seconds: number): string {
  return `−${formatTime(seconds)}`;
}

/** Pour les lecteurs d'écran : « 1 min 05 s », « 45 s ». */
export function speakTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return minutes > 0 ? `${minutes} min ${String(secs).padStart(2, '0')} s` : `${secs} s`;
}
