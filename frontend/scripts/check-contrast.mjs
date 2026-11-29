// Vérifie les contrastes des jetons de couleur (ADR 0017) : chaque paire texte et fond du
// thème clair et du thème sombre doit atteindre le seuil WCAG 2.2. Lancé par la CI
// (`npm run theme:check`) ; échoue au moindre écart.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

/** Les jetons d'un bloc (`:root {` ou `:root.dark {`). */
function tokens(selector) {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*oklch\(([^)]*)\)/g)].map(([, name, value]) => [name, value]),
  );
}

/** OKLCH vers sRGB linéaire (Björn Ottosson) ; l'opacité éventuelle est ignorée. */
function linear(value) {
  const [L, C, h] = value.split('/')[0].trim().split(/\s+/).map(Number);
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c)));
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (x, y) => {
  const [hi, lo] = [luminance(linear(x)), luminance(linear(y))].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

/** [texte, fond, seuil] : 4,5 pour le texte, 3 pour les contours de champ (WCAG 1.4.11). */
const PAIRS = [
  ['foreground', 'background', 4.5],
  ['card-foreground', 'card', 4.5],
  ['popover-foreground', 'popover', 4.5],
  ['muted-foreground', 'background', 4.5],
  ['muted-foreground', 'muted', 4.5],
  ['muted-foreground', 'card', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['primary-foreground', 'primary', 4.5],
  ['primary', 'background', 4.5],
  ['primary', 'card', 4.5],
  ['destructive', 'background', 4.5],
  ['success', 'background', 4.5],
  ['warning', 'background', 4.5],
  ['info', 'background', 4.5],
  ['highlight-foreground', 'highlight', 4.5],
  ['sidebar-foreground', 'sidebar', 4.5],
  ['sidebar-primary-foreground', 'sidebar-primary', 4.5],
  ['input', 'background', 3],
];

let failures = 0;
for (const [theme, selector] of [
  ['clair', ':root'],
  ['sombre', ':root.dark'],
]) {
  const own = tokens(selector);
  const all = { ...tokens(':root'), ...own };
  for (const [text, background, min] of PAIRS) {
    const ratio = contrast(all[text], all[background]);
    const ok = ratio >= min;
    failures += ok ? 0 : 1;
    console.log(
      `${ok ? 'ok    ' : 'ÉCHEC '} ${theme.padEnd(6)} ${text} sur ${background} : ${ratio.toFixed(2)} (min ${min})`,
    );
  }
}
if (failures > 0) {
  console.error(`\n${failures} paire(s) sous le seuil WCAG 2.2.`);
  process.exit(1);
}
console.log('\nTous les contrastes atteignent le seuil WCAG 2.2.');
