/** One falling paper scrap, in viewport fractions. */
export interface Scrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  phase: number;
  size: number;
  colour: string;
}

/** Seeds confetti in the given colours (plus cream), spread above and over the screen. */
export function seedConfetti(
  colours: readonly string[],
  count: number,
  random: () => number,
): Scrap[] {
  const palette = [...colours, ...colours, '#fff6e4'];
  return Array.from({ length: count }, () => ({
    x: random(),
    y: random() * 1.6 - 1.1,
    vx: (random() - 0.5) * 0.05,
    vy: 0.09 + random() * 0.14,
    spin: 3 + random() * 8,
    phase: random() * 6.28,
    size: 0.006 + random() * 0.008,
    colour: palette[Math.floor(random() * palette.length) % palette.length] ?? '#fff6e4',
  }));
}

/** Advances scraps by `dt` seconds, recycling those that leave the bottom. */
export function stepConfetti(scraps: Scrap[], dt: number): void {
  for (const s of scraps) {
    s.phase += s.spin * dt;
    s.x += (s.vx + Math.sin(s.phase * 0.5) * 0.02) * dt;
    s.y += s.vy * dt;
    if (s.y > 1.05) s.y -= 1.15;
  }
}

/** Draws the scraps; the width narrows with the spin phase to fake a tumble. */
export function drawConfetti(
  g: CanvasRenderingContext2D,
  scraps: readonly Scrap[],
  w: number,
  h: number,
): void {
  g.clearRect(0, 0, w, h);
  for (const s of scraps) {
    const size = s.size * w;
    g.save();
    g.translate(s.x * w, s.y * h);
    g.rotate(s.phase * 0.35);
    g.fillStyle = s.colour;
    g.fillRect(
      -size / 2,
      -size / 3,
      size * Math.max(0.15, Math.abs(Math.cos(s.phase))),
      size * 0.66,
    );
    g.restore();
  }
}
