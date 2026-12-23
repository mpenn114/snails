/**
 * The SNAILS wordmark: original hand-drawn lettering built from thick rounded strokes, with a
 * spiral-shell mascot perched on the last letter. Layers per letter: ink outline, extruded depth,
 * gradient face and a gloss line, so it reads on any background from across a room.
 */

/** Letter skeletons on a 0..100 tall grid, with their advance widths. */
const LETTERS: readonly (readonly [d: string, width: number])[] = [
  ['M64 30C56 10 12 12 12 37C12 60 66 48 66 75C66 100 24 104 10 84', 84],
  ['M12 92V24L62 90V20', 86],
  ['M8 92L38 20L68 92M22 66H54', 86],
  ['M14 22V90', 38],
  ['M14 20V90H54', 66],
  ['M64 30C56 10 12 12 12 37C12 60 66 48 66 75C66 100 24 104 10 84', 78],
];

const DEPTH = 9;

function letter(d: string, x: number, i: number, id: string): string {
  const path = (extra: string): string =>
    `<path d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  return (
    `<g class="logo-letter" style="--i:${i}" transform="translate(${x} 0)">` +
    `<g transform="translate(0 ${DEPTH})">${path('stroke="#1b1230" stroke-width="34"')}</g>` +
    path('stroke="#1b1230" stroke-width="34"') +
    `<g transform="translate(0 ${DEPTH - 2})">${path('stroke="#9a3c12" stroke-width="22"')}</g>` +
    path(`stroke="url(#snl-face${id})" stroke-width="22"`) +
    `<g transform="translate(-3 -5)">${path('stroke="#fff3d6" stroke-width="4" opacity=".75" stroke-dasharray="46 240"')}</g>` +
    `</g>`
  );
}

/** Spiral shell and eye stalks sitting on the wordmark. */
function mascot(x: number, id: string): string {
  return (
    `<g class="logo-snail" transform="translate(${x} 4)">` +
    '<path d="M-8 92c2-14 14-20 30-20h40c2-18 6-30 14-38" fill="none" stroke="#1b1230" stroke-width="24" stroke-linecap="round"/>' +
    '<path d="M-8 92c2-14 14-20 30-20h40c2-18 6-30 14-38" fill="none" stroke="#b6e067" stroke-width="15" stroke-linecap="round"/>' +
    '<g class="logo-stalks" stroke="#1b1230" stroke-linecap="round" fill="none">' +
    '<path d="M74 40V12M86 42L100 20" stroke-width="10"/><path d="M74 40V12M86 42L100 20" stroke="#b6e067" stroke-width="4"/></g>' +
    '<g class="logo-eyes"><circle cx="74" cy="10" r="11" fill="#fff" stroke="#1b1230" stroke-width="4"/><circle cx="77" cy="11" r="4.5" fill="#1b1230"/>' +
    '<circle cx="101" cy="18" r="10" fill="#fff" stroke="#1b1230" stroke-width="4"/><circle cx="104" cy="19" r="4" fill="#1b1230"/></g>' +
    `<circle cx="28" cy="48" r="40" fill="url(#snl-shell${id})" stroke="#1b1230" stroke-width="6"/>` +
    '<path d="M28 48a9 9 0 1 1 9 9a16 16 0 1 1-16-16a24 24 0 1 1 24 24a31 31 0 0 1-44-4" fill="none" stroke="#7a2f10" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M2 30a32 32 0 0 1 22-16" fill="none" stroke="#fff3d6" stroke-width="5" stroke-linecap="round" opacity=".8"/>' +
    '</g>'
  );
}

/** Numbers each wordmark, so its gradients never resolve to another (perhaps hidden) copy. */
let instances = 0;

/** The complete wordmark as an inline SVG (`class="snl-logo"`; animated only with motion). */
export function logoSvg(): string {
  const id = `-${++instances}`;
  let x = 20;
  const letters = LETTERS.map(([d, w], i) => {
    const out = letter(d, x, i, id);
    x += w;
    return out;
  }).join('');
  const width = x + 118;
  return (
    `<svg class="snl-logo" viewBox="0 -14 ${width} 138" role="img" aria-label="Snails">` +
    `<defs><linearGradient id="snl-face${id}" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="104">` +
    '<stop offset="0" stop-color="#ffe9a6"/><stop offset=".45" stop-color="#ffb03d"/><stop offset="1" stop-color="#ee6a24"/></linearGradient>' +
    `<radialGradient id="snl-shell${id}" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffc56b"/><stop offset=".6" stop-color="#f07a2a"/><stop offset="1" stop-color="#b9471a"/></radialGradient></defs>` +
    `${letters}${mascot(x + 4, id)}</svg>`
  );
}

/** Styles of the wordmark: a staggered drop-in, then a gentle shell bob and blink. */
export const LOGO_CSS = `
.snl-logo{display:block;width:100%;height:auto;overflow:visible;filter:drop-shadow(0 10px 14px rgba(0,0,0,.35))}
.logo-letter{animation:logo-drop .6s cubic-bezier(.2,1.6,.4,1) both;animation-delay:calc(var(--i) * 70ms)}
@keyframes logo-drop{from{opacity:0;translate:0 -46px}}
.logo-snail{animation:logo-bob 3.8s ease-in-out infinite}
@keyframes logo-bob{50%{translate:0 -6px}}
.logo-eyes{animation:logo-blink 4.6s infinite;transform-origin:87px 14px}
@keyframes logo-blink{0%,93%,100%{scale:1 1}96%{scale:1 .15}}
@media (prefers-reduced-motion:reduce){.logo-letter,.logo-snail,.logo-eyes{animation:none}}
`;
