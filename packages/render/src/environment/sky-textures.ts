/** Procedural horizon textures (clouds, distant garden), painted once on the CPU. */
import * as THREE from 'three';

/** Elevation range (radians) covered by the cloud texture's v axis. */
export const CLOUD_ELEVATION = { min: 0, max: 0.62 } as const;
/** Elevation range (radians) covered by the garden silhouette texture's v axis. */
export const GARDEN_ELEVATION = { min: -0.045, max: 0.215 } as const;

/** A single-image RGBA canvas; x wraps around (azimuth), y goes up (elevation). */
export interface Raster {
  width: number;
  height: number;
  data: Uint8Array<ArrayBuffer>;
}

/** Deterministic pseudo-random in [0, 1). */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

/** A cumulus as overlapping discs over a flat base at `y0`; sizes in pixels. */
function cloudPuffs(cx: number, y0: number, size: number, seed: number): Puff[] {
  const n = 7;
  const puffs: Puff[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    const hump = 1 - Math.abs(t) * 1.5;
    const r = size * (0.2 + hump * 0.22 + rand(seed + i * 3.7) * 0.1);
    puffs.push({ x: cx + t * size * 2.1, y: y0 + r * 0.45 + rand(seed + i) * size * 0.1, r });
  }
  return puffs;
}

/** Composites one cloud: R = light (0 shade .. 1 lit), A = coverage. */
function paintCloud(out: Raster, puffs: Puff[], y0: number, size: number, alpha: number): void {
  const xs = puffs.map((p) => p.x);
  const x0 = Math.floor(Math.min(...xs) - size);
  const x1 = Math.ceil(Math.max(...xs) + size);
  const y1 = Math.min(out.height - 1, Math.ceil(y0 + size * 1.4));
  for (let y = Math.max(0, Math.floor(y0 - 3)); y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let cover = 0;
      let light = 0;
      for (const p of puffs) {
        const d = Math.hypot(x - p.x, y - p.y);
        const c = 1 - smooth(p.r - 1.5, p.r + 1.5, d);
        if (c <= 0) continue;
        // Each puff is lit from above; later puffs overlap earlier ones with a soft edge.
        const l = smooth(-0.75, 0.85, (y - p.y) / p.r - ((x - p.x) / p.r) * 0.25);
        light = light * (1 - c) + l * c;
        cover = Math.max(cover, c);
      }
      cover *= smooth(y0 - 2, y0 + 3, y);
      if (cover <= 0) continue;
      const shade = light * (0.55 + 0.45 * smooth(y0, y0 + size * 0.6, y));
      const i = (y * out.width + (((x % out.width) + out.width) % out.width)) * 4;
      const a = cover * alpha;
      const under = (out.data[i + 3] as number) / 255;
      out.data[i] = Math.round((out.data[i] as number) * (1 - a) + shade * 255 * a);
      out.data[i + 3] = Math.round((a + under * (1 - a)) * 255);
    }
  }
}

/** Paints a ring of puffy clouds: small hazy ones near the horizon, big ones higher up. */
export function paintClouds(width: number, height: number): Raster {
  const out: Raster = { width, height, data: new Uint8Array(width * height * 4) };
  const layers = [
    { count: 16, lo: 0.06, hi: 0.14, size: 0.012, alpha: 0.85 },
    { count: 9, lo: 0.2, hi: 0.4, size: 0.022, alpha: 1 },
    { count: 6, lo: 0.45, hi: 0.75, size: 0.03, alpha: 1 },
  ];
  layers.forEach((l, li) => {
    for (let i = 0; i < l.count; i++) {
      const seed = li * 57 + i * 5.3;
      const cx = ((i + rand(seed) * 0.7) / l.count) * width;
      const y0 = (l.lo + rand(seed + 1) * (l.hi - l.lo)) * height;
      const size = l.size * width * (0.7 + rand(seed + 2) * 0.6);
      paintCloud(out, cloudPuffs(cx, y0, size, seed), y0, size, l.alpha);
    }
  });
  return out;
}

type Inside = (x: number, y: number) => boolean;

/** Fills `inside` over a box into channel `ch` (0 = far layer, 1 = near layer), x wrapping. */
function fill(out: Raster, box: [number, number, number, number], ch: 0 | 1, inside: Inside): void {
  const [x0, x1, y0, y1] = box;
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(out.height - 1, y1); y++) {
    for (let x = Math.floor(x0); x <= x1; x++) {
      if (!inside(x, y)) continue;
      const i = (y * out.width + (((x % out.width) + out.width) % out.width)) * 4;
      out.data[i + ch] = 255;
    }
  }
}

function disc(out: Raster, cx: number, cy: number, r: number, ch: 0 | 1): void {
  fill(out, [cx - r, cx + r, cy - r, cy + r], ch, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
}

/** A tapering blade curving from the ground to `h`, leaning by `lean` pixels. */
function blade(out: Raster, x: number, h: number, lean: number, ch: 0 | 1): void {
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    disc(out, x + lean * t * t, h * t * (1.15 - 0.15 * t), Math.max(1, h * 0.045 * (1 - t)), ch);
  }
}

/** A daisy: stem, a ring of rounded petals and a heart, plus two leaves. */
function daisy(out: Raster, x: number, h: number, r: number, ch: 0 | 1): void {
  fill(out, [x - 2, x + 2, 0, h], ch, () => true);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (const [at, size] of [
      [0.55, 0.14],
      [0.8, 0.2],
      [1.02, 0.22],
    ] as const) {
      disc(out, x + Math.cos(a) * r * at, h + Math.sin(a) * r * at, r * size, ch);
    }
  }
  disc(out, x, h, r * 0.45, ch);
  blade(out, x, h * 0.55, h * 0.35, ch);
  blade(out, x, h * 0.45, -h * 0.3, ch);
}

/** A tulip: stem, cup with three points. */
function tulip(out: Raster, x: number, h: number, r: number, ch: 0 | 1): void {
  fill(out, [x - 2, x + 2, 0, h], ch, () => true);
  fill(out, [x - r, x + r, h - r, h + r * 1.3], ch, (px, py) => {
    const u = (px - x) / r;
    const v = (py - h) / r;
    if (v <= 0) return u * u + v * v <= 1;
    return Math.abs(u) <= 1 && v <= 0.4 + 0.8 * Math.abs(Math.cos(u * Math.PI));
  });
  blade(out, x, h * 0.8, h * 0.25, ch);
}

/** A toadstool with a domed cap. */
function toadstool(out: Raster, x: number, h: number, ch: 0 | 1): void {
  fill(out, [x - h * 0.15, x + h * 0.15, 0, h * 0.65], ch, () => true);
  fill(out, [x - h * 0.6, x + h * 0.6, h * 0.55, h], ch, (px, py) => {
    return ((px - x) / (h * 0.6)) ** 2 + ((py - h * 0.55) / (h * 0.45)) ** 2 <= 1;
  });
}

function fence(out: Raster, x: number, h: number, pickets: number): void {
  const w = h * 0.22;
  for (let i = 0; i < pickets; i++) {
    const cx = x + i * w * 1.6;
    fill(out, [cx - w / 2, cx + w / 2, 0, h], 0, (px, py) => py <= h - Math.abs(px - cx));
  }
  for (const y of [h * 0.35, h * 0.65]) {
    fill(out, [x, x + pickets * w * 1.6, y, y + w * 0.4], 0, () => true);
  }
}

/** A terracotta flowerpot holding a round bush. */
function pot(out: Raster, x: number, h: number, ch: 0 | 1): void {
  fill(out, [x - h, x + h, 0, h], ch, (px, py) => Math.abs(px - x) <= h * (0.3 + 0.22 * (py / h)));
  fill(out, [x - h * 0.62, x + h * 0.62, h * 0.85, h * 1.08], ch, () => true);
  for (let k = 0; k < 5; k++) {
    disc(out, x + (k - 2) * h * 0.24, h * (1.25 + 0.2 * rand(k + x)), h * 0.27, ch);
  }
}

/** A continuous low hedge so everything on the horizon stands on something. */
function hedge(out: Raster): void {
  const h = out.height;
  for (let x = 0, i = 0; x < out.width; x += h * 0.14, i++) {
    disc(out, x, h * (0.03 + rand(i) * 0.05), h * (0.07 + rand(i + 0.3) * 0.08), 0);
  }
}

/** Box blur of the two coverage channels (soft out-of-focus look), x wrapping. */
function blur(out: Raster, radius: number): void {
  const { width: w, height: h, data } = out;
  for (const horizontal of [true, false]) {
    const src = data.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (const ch of [0, 1]) {
          let sum = 0;
          for (let d = -radius; d <= radius; d++) {
            const sx = horizontal ? (x + d + w) % w : x;
            const sy = horizontal ? y : Math.min(h - 1, Math.max(0, y + d));
            sum += src[(sy * w + sx) * 4 + ch] as number;
          }
          data[(y * w + x) * 4 + ch] = Math.round(sum / (radius * 2 + 1));
        }
      }
    }
  }
}

/** Paints clumps of giant garden things round the horizon: R = far layer, G = near layer. */
export function paintGarden(width: number, height: number): Raster {
  const out: Raster = { width, height, data: new Uint8Array(width * height * 4) };
  const h = height;
  const clumps = 11;
  hedge(out);
  for (let i = 0; i < clumps; i++) {
    const x = ((i + rand(i + 40) * 0.5) / clumps) * width;
    const s = (n: number): number => rand(i * 11 + n);
    if (i % 3 === 0) fence(out, x - h * 0.5, h * (0.34 + s(1) * 0.08), 9);
    for (let k = 0; k < 9; k++) {
      const bx = x + h * (0.25 + k * 0.07);
      blade(out, bx, h * (0.18 + s(k + 2) * 0.35), (s(k + 20) - 0.5) * h * 0.4, 1);
    }
    if (i % 3 === 1) pot(out, x - h * 0.3, h * 0.3, 1);
    if (i % 2 === 0) daisy(out, x, h * (0.55 + s(9) * 0.18), h * 0.2, i % 4 === 0 ? 0 : 1);
    else tulip(out, x + h * 0.15, h * (0.45 + s(9) * 0.2), h * 0.09, 0);
    if (i % 3 === 2) toadstool(out, x - h * 0.55, h * (0.3 + s(12) * 0.2), 1);
  }
  blur(out, Math.max(1, Math.round(height / 130)));
  return out;
}

/** Uploads a raster as a linear-filtered texture that wraps in azimuth. */
export function rasterTexture(r: Raster): THREE.DataTexture {
  const tex = new THREE.DataTexture(r.data, r.width, r.height, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
