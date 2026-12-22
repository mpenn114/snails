/** Outline colour of every icon (matches the UI ink). */
export const INK = '#2b2438';

/** Colours shared by the icons; light always comes from the top left. */
export const C = {
  white: '#fff8ea',
  paper: '#f6e9c9',
  gold: '#ffcf4d',
  orange: '#ff8a3d',
  red: '#e8505b',
  pink: '#f59ab0',
  purple: '#9b6bd6',
  blue: '#4aa8e0',
  cyan: '#9ae4ee',
  teal: '#2fb8a0',
  green: '#8fd14f',
  leaf: '#5c9a34',
  brown: '#a56b3f',
  stone: '#a9a7b8',
  steel: '#c5ced9',
  dark: '#5a5470',
} as const;

/** An outlined filled path. */
export function path(d: string, fill: string, width = 2.5): string {
  return `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
}

/** An outlined circle. */
export function circle(cx: number, cy: number, r: number, fill: string, width = 2.5): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="${width}"/>`;
}

/** An unoutlined stroke, for details, motion lines and rope. */
export function line(d: string, colour: string, width = 2.5): string {
  return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Soft highlight (lit top-left side). */
export function shine(d: string, width = 2.5): string {
  return `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="${width}" stroke-linecap="round"/>`;
}

/** Soft shading wash (shadowed bottom-right side). */
export function shade(d: string): string {
  return `<path d="${d}" fill="${INK}" fill-opacity=".22"/>`;
}

/** A round object with highlight and shade: stones, drops, bombs. */
export function ball(cx: number, cy: number, r: number, fill: string): string {
  const k = r * 0.72;
  return (
    circle(cx, cy, r, fill) +
    shade(
      `M${cx + k} ${cy - k}A${r} ${r} 0 0 1 ${cx - k} ${cy + k}A${r * 1.25} ${r * 1.25} 0 0 0 ${cx + k} ${cy - k}Z`,
    ) +
    shine(
      `M${cx - r * 0.62} ${cy - r * 0.1}A${r * 0.62} ${r * 0.62} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.62}`,
    )
  );
}

/** The signature spiral shell: centre, radius and colour. */
export function shell(cx: number, cy: number, r: number, fill: string): string {
  const s = r / 16;
  return (
    ball(cx, cy, r, fill) +
    line(
      `M${cx + 9 * s} ${cy + s}c0 ${6 * s} ${-8 * s} ${9 * s} ${-13 * s} ${5 * s}c${-5 * s} ${-4 * s} ${-3 * s} ${-12 * s} ${3 * s} ${-12 * s}c${5 * s} 0 ${7 * s} ${6 * s} ${3 * s} ${8 * s}c${-2 * s} ${1.4 * s} ${-5 * s} 0 ${-4 * s} ${-3 * s}`,
      INK,
      Math.max(1.6, 2.2 * s),
    )
  );
}

/** A four-point sparkle. */
export function spark(cx: number, cy: number, r: number, fill: string = C.gold): string {
  const q = r * 0.28;
  return path(
    `M${cx} ${cy - r}L${cx + q} ${cy - q}L${cx + r} ${cy}L${cx + q} ${cy + q}L${cx} ${cy + r}L${cx - q} ${cy + q}L${cx - r} ${cy}L${cx - q} ${cy - q}Z`,
    fill,
    1.6,
  );
}

/** A water drop with highlight. */
export function drop(cx: number, cy: number, r: number, fill: string): string {
  return (
    path(
      `M${cx} ${cy - r * 1.7}C${cx + r * 0.3} ${cy - r}${' '}${cx + r} ${cy - r * 0.6} ${cx + r} ${cy}a${r} ${r} 0 0 1 ${-2 * r} 0c0 ${-r * 0.6} ${r * 0.7} ${-r} ${r} ${-r * 1.7}Z`,
      fill,
      2.2,
    ) + shine(`M${cx - r * 0.55} ${cy}a${r * 0.55} ${r * 0.55} 0 0 0 ${r * 0.3} ${r * 0.45}`, 2)
  );
}
