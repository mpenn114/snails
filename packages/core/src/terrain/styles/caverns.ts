import { MATERIAL_ROCK } from '../materials.js';
import type { Rng } from '../../rng.js';
import type { ValueNoise } from '../noise.js';
import { buildTunnel, tunnelCarve, wobblyPath, type Pt, type Tunnel } from './features.js';
import { SEA_DEPTH } from './island.js';
import { extraFeatures, smoothstep as smooth } from './shared.js';
import type { StyleConfig, StyleField, TerrainStyleImpl } from './types.js';

/** Height of the mesa top above the water (m). */
const MESA_RISE = 7.5;
/** Height of the shoreline shelf above the water (m). */
const SHELF_RISE = 1;
/** Radius of the connecting tunnels (m). */
const TUNNEL_RADIUS = 1.6;
/** Radius of the arched entrance tunnels (m). */
const MOUTH_RADIUS = 2.4;
/** Skylight radius as a share of its chamber's smaller half width: most of the dome is open. */
const SKYLIGHT_SHARE = 0.85;
/** Rise per metre of the ramps (a comfortable crawl). */
const RAMP_GRADE = 0.8;
/** Half width of the ramps up the cliff (m). */
const RAMP_HALF = 3.2;
/** Half width of the ramp leading out of a chamber (m). */
const EXIT_HALF = 2.4;
/** Metres of soil left on top of the mesa before the rock starts. */
const TOPSOIL = 1.2;

interface Chamber {
  /** Centre in metres. */
  x: number;
  z: number;
  /** Floor height (m). */
  floor: number;
  /** Half widths (m) and dome height (m). */
  rx: number;
  rz: number;
  ry: number;
}

/** The mesa's measurements in metres, derived from the grid. */
interface Layout {
  cx: number;
  cz: number;
  /** Radius where the cliff stands (m). */
  cliff: number;
}

interface Bump {
  x: number;
  z: number;
  /** Radius (m) and height (m, negative for a hollow). */
  r: number;
  h: number;
}

/** The mesa's shape caches, per column (row-major z * nx + x). */
interface Mesa {
  /** Horizontal signed distance (m) to the cliff outline; negative inside. */
  D: Float32Array;
  /** Top height (m). */
  T: Float32Array;
  /** 1 where the top is a rocky knoll. */
  rocky: Uint8Array;
  /** Low ground (shelf and sea floor) height (m). */
  low: Float32Array;
}

/** Rocky knolls and shallow hollows on top, kept clear of the chambers' roofs. */
function makeBumps(nx: number, nz: number, lay: Layout, chambers: Chamber[], rng: Rng): Bump[] {
  const out: Bump[] = [];
  const place = (n: number, r0: number, r1: number, h0: number, h1: number, far: boolean): void => {
    for (let tries = 0, got = 0; got < n && tries < 40; tries++) {
      const a = rng.range(0, Math.PI * 2);
      const d = lay.cliff * rng.range(0.3, 0.75);
      const b = { x: lay.cx + Math.cos(a) * d, z: lay.cz + Math.sin(a) * d };
      const r = rng.range(r0, r1);
      const h = rng.range(h0, h1);
      const near = chambers.some((ch) => Math.hypot(ch.x - b.x, ch.z - b.z) < ch.rx + r + 2.5);
      if (far && near) continue;
      out.push({ ...b, r, h });
      got++;
    }
  };
  const more = extraFeatures(nx, nz, 3);
  place(3 + more, 3, 5, 1.6, 2.4, false);
  place(2 + more, 3, 4.5, -1, -0.7, true);
  return out;
}

/**
 * Height cap (m) of the wide ramps cut into the cliff: they start at the shelf just outside the
 * outline and climb inwards at `RAMP_GRADE` until they meet the top.
 */
function rampCap(c: StyleConfig, lay: Layout, ramps: number[], mx: number, mz: number, d: number) {
  const a = Math.atan2(mz - lay.cz, mx - lay.cx);
  const r = Math.hypot(mx - lay.cx, mz - lay.cz);
  let side = Infinity;
  for (const ra of ramps) {
    const off = Math.abs(Math.atan2(Math.sin(a - ra), Math.cos(a - ra)));
    side = Math.min(side, off * r - RAMP_HALF);
  }
  const climb = c.waterLevel + SHELF_RISE + Math.max(0, 0.5 - d) * RAMP_GRADE;
  return climb + Math.max(0, side) * 4;
}

/** Builds the mesa caches: warped outline distance, rolling top with knolls, hollows, a tier. */
function buildMesa(
  c: StyleConfig,
  noise: ValueNoise,
  lay: Layout,
  bumps: Bump[],
  tier: number,
  ramps: number[],
) {
  const n = c.nx * c.nz;
  const mesa: Mesa = {
    D: new Float32Array(n),
    T: new Float32Array(n),
    rocky: new Uint8Array(n),
    low: new Float32Array(n),
  };
  const cs = c.cellSize;
  const hf = cs * c.hillFrequency;
  const sea = c.waterLevel - SEA_DEPTH;
  for (let z = 0; z < c.nz; z++) {
    for (let x = 0; x < c.nx; x++) {
      const i = z * c.nx + x;
      const [mx, mz] = [x * cs, z * cs];
      const R =
        lay.cliff +
        2 * noise.fbm2(x * hf * 0.9 + 40, z * hf * 0.9 - 7, 2) +
        0.8 * noise.fbm2(x * hf * 2.7 + 3, z * hf * 2.7 + 21, 2);
      const d = Math.hypot(mx - lay.cx, mz - lay.cz) - R;
      mesa.D[i] = d;
      let top = c.waterLevel + MESA_RISE + 2 * noise.fbm2(x * hf * 1.4, z * hf * 1.4 + 9, 2);
      const proj = (mx - lay.cx) * Math.cos(tier) + (mz - lay.cz) * Math.sin(tier);
      top += 1.2 * smooth(lay.cliff * 0.25, lay.cliff * 0.25 + 2.5, proj);
      for (const b of bumps) {
        const g = Math.exp(-(((mx - b.x) / b.r) ** 2 + ((mz - b.z) / b.r) ** 2));
        top += b.h * g;
        if (b.h > 0 && g > 0.45) mesa.rocky[i] = 1;
      }
      mesa.T[i] = Math.min(top, rampCap(c, lay, ramps, mx, mz, d));
      const shelf = smooth(6, 3, d);
      const low = c.waterLevel + SHELF_RISE + 0.35 * noise.fbm2(x * hf * 3 + 5, z * hf * 3 + 9, 2);
      mesa.low[i] = sea + shelf * (low - sea);
    }
  }
  return mesa;
}

/** Signed distance (m) of the mesa solid at a cell: clean cliffs with strata ledges and a lean. */
function mesaSdf(c: StyleConfig, m: Mesa, i: number, y: number): number {
  const my = y * c.cellSize;
  const wall = (m.D[i] as number) + 0.3 * Math.sin(my * 2.3) + 0.05 * (my - c.waterLevel);
  return Math.max(my - (m.T[i] as number), wall);
}

/** 2-3 domed chambers with flat floors on a ring around the mesa centre. */
function makeChambers(c: StyleConfig, lay: Layout, rng: Rng): Chamber[] {
  const n = 2 + rng.int(0, 1) + extraFeatures(c.nx, c.nz, 3);
  // The first chamber faces +z so one mouth shows from the default wide camera.
  const a0 = Math.PI / 2 + rng.range(-0.4, 0.4);
  const out: Chamber[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * Math.PI * 2) / n + rng.range(-0.3, 0.3);
    const dist = lay.cliff * rng.range(0.28, 0.4);
    out.push({
      x: lay.cx + Math.cos(a) * dist,
      z: lay.cz + Math.sin(a) * dist,
      floor: c.waterLevel + rng.range(1.2, 1.6),
      rx: rng.range(2.6, 3.9),
      rz: rng.range(2.6, 3.9),
      ry: rng.range(2.5, 2.8),
    });
  }
  return out;
}

/** Carve value (m, positive = void) of one flat-floored dome chamber at a point in metres. */
function chamberCarve(ch: Chamber, x: number, y: number, z: number): number {
  const dy = Math.max(0, y - ch.floor) / ch.ry;
  const n = Math.hypot((x - ch.x) / ch.rx, (z - ch.z) / ch.rz, dy);
  return Math.min((1 - n) * Math.min(ch.rx, ch.rz), y - ch.floor);
}

/** A shaft dropping from the sky into a chamber (metres). */
type Shaft = { x: number; z: number; floor: number; r: number };

/** An open ramp climbing from a chamber floor to the mesa top (metres; `dx,dz` is unit). */
type Exit = { x: number; z: number; floor: number; dx: number; dz: number; start: number };

/** Carve value (m, positive = void) of one chamber's exit ramp at a point in metres. */
function exitCarve(e: Exit, x: number, y: number, z: number): number {
  const along = (x - e.x) * e.dx + (z - e.z) * e.dz;
  const side = Math.abs((x - e.x) * e.dz - (z - e.z) * e.dx);
  const floor = e.floor + Math.max(0, along - e.start) * RAMP_GRADE;
  const end = e.start + MESA_RISE / RAMP_GRADE;
  return Math.min(EXIT_HALF - side, y - floor, along, end - along);
}

/**
 * The cave carve function: chambers, tunnels and skylight shafts. Values at or below `-band`
 * (the generator's SDF clamp, 4 cells) never change the grid, so each feature skips points
 * outside its box padded by enough to guarantee that; the result is identical to evaluating
 * every feature everywhere, just much faster.
 */
function caveCarver(
  cs: number,
  chambers: Chamber[],
  tunnels: Tunnel[],
  shafts: Shaft[],
  exits: Exit[],
): (x: number, y: number, z: number) => number {
  const band = 4 * cs;
  const boxes = chambers.map((ch) => {
    const pad = (band * Math.max(ch.rx, ch.ry, ch.rz)) / Math.min(ch.rx, ch.rz, ch.ry) + cs;
    return {
      ch,
      x0: ch.x - ch.rx - pad,
      x1: ch.x + ch.rx + pad,
      z0: ch.z - ch.rz - pad,
      z1: ch.z + ch.rz + pad,
      y0: ch.floor - band - cs,
      y1: ch.floor + ch.ry + pad,
    };
  });
  const reach = (sh: Shaft) => sh.r + band + cs;
  // The generator walks y innermost, so candidates are filtered once per column.
  let col = -1;
  let cBoxes: typeof boxes = [];
  let cTunnels: Tunnel[] = [];
  let cShafts: Shaft[] = [];
  return (x, y, z) => {
    const mx = x * cs;
    const my = y * cs;
    const mz = z * cs;
    const key = z * 65536 + x;
    if (key !== col) {
      col = key;
      cBoxes = boxes.filter((b) => mx >= b.x0 && mx <= b.x1 && mz >= b.z0 && mz <= b.z1);
      cTunnels = tunnels.filter(
        (t) =>
          mx >= (t.bounds[0] as number) &&
          mx <= (t.bounds[3] as number) &&
          mz >= (t.bounds[2] as number) &&
          mz <= (t.bounds[5] as number),
      );
      cShafts = shafts.filter(
        (s) => Math.abs(mx - s.x) <= reach(s) && Math.abs(mz - s.z) <= reach(s),
      );
    }
    let v = -Infinity;
    for (const b of cBoxes) {
      if (my < b.y0 || my > b.y1) continue;
      v = Math.max(v, chamberCarve(b.ch, mx, my, mz));
    }
    for (const t of cTunnels) v = Math.max(v, tunnelCarve(t, mx, my, mz));
    for (const sh of cShafts) {
      if (my < sh.floor - reach(sh)) continue;
      v = Math.max(v, Math.min(sh.r - Math.hypot(mx - sh.x, mz - sh.z), my - sh.floor));
    }
    for (const e of exits) v = Math.max(v, exitCarve(e, mx, my, mz));
    return v;
  };
}

/** Thinnest roof left standing (m): thinner ones are opened to the sky. */
const MIN_ROOF = 2.8;

/**
 * Opens any cave column whose roof would be a thin crust: everything above its highest void that
 * comes within `MIN_ROOF` of the top goes too.
 */
function openThinRoofs(
  cs: number,
  nx: number,
  top: Float32Array,
  carve: (x: number, y: number, z: number) => number,
): (x: number, y: number, z: number) => number {
  let col = -1;
  let from = Infinity;
  return (x, y, z) => {
    const key = z * nx + x;
    if (key !== col) {
      col = key;
      from = Infinity;
      const t = top[key] as number;
      for (let h = t; h > t - MIN_ROOF; h -= cs) {
        if (carve(x, h / cs, z) > 0) from = h;
      }
    }
    const v = carve(x, y, z);
    return y * cs < from ? v : Math.max(v, Math.min(cs, y * cs - from + cs / 2));
  };
}

/** Outline distance (m) of the mesa at a position in metres, clamped to the grid. */
function outline(c: StyleConfig, M: Mesa, x: number, z: number): number {
  const ix = Math.min(c.nx - 1, Math.max(0, Math.round(x / c.cellSize)));
  const iz = Math.min(c.nz - 1, Math.max(0, Math.round(z / c.cellSize)));
  return M.D[iz * c.nx + ix] as number;
}

/** Tunnel from a chamber outwards to a mouth on the shoreline shelf, at ground level. */
function entranceTunnel(c: StyleConfig, M: Mesa, lay: Layout, ch: Chamber, rng: Rng): Tunnel {
  const a = Math.atan2(ch.z - lay.cz, ch.x - lay.cx) + rng.range(-0.3, 0.3);
  const shelf = c.waterLevel + SHELF_RISE;
  let r = Math.hypot(ch.x - lay.cx, ch.z - lay.cz);
  const px = (rr: number): [number, number] => [
    lay.cx + Math.cos(a) * rr,
    lay.cz + Math.sin(a) * rr,
  ];
  while (r < lay.cliff + 12 && outline(c, M, ...px(r)) < 0.3) r += 0.5;
  const [ex, ez] = px(r + 2.5);
  const y = shelf + MOUTH_RADIUS - 0.1;
  const start: Pt = { x: ch.x, y: ch.floor + MOUTH_RADIUS - 0.1, z: ch.z };
  return buildTunnel(
    wobblyPath(rng, start, { x: ex, y, z: ez }, { segments: 8, sideways: 1.2, vertical: 0.3 }),
    MOUTH_RADIUS,
  );
}

/** Tunnels joining the chambers in a chain (a ring when there are three). */
function linkTunnels(chambers: Chamber[], rng: Rng): Tunnel[] {
  const out: Tunnel[] = [];
  const n = chambers.length;
  for (let i = 0; i < (n > 2 ? n : 1); i++) {
    const a = chambers[i] as Chamber;
    const b = chambers[(i + 1) % n] as Chamber;
    const pa: Pt = { x: a.x, y: a.floor + TUNNEL_RADIUS - 0.1, z: a.z };
    const pb: Pt = { x: b.x, y: b.floor + TUNNEL_RADIUS - 0.1, z: b.z };
    out.push(
      buildTunnel(
        wobblyPath(rng, pa, pb, { segments: 6, sideways: 1.5, vertical: 0.3 }),
        TUNNEL_RADIUS,
      ),
    );
  }
  return out;
}

/** A wide skylight over every chamber, leaving an overhanging rim of dome around it. */
function makeShafts(chambers: Chamber[], rng: Rng): Shaft[] {
  return chambers.map((ch) => ({
    x: ch.x + rng.range(-0.15, 0.15) * ch.rx,
    z: ch.z + rng.range(-0.15, 0.15) * ch.rz,
    floor: ch.floor + 1,
    r: Math.min(ch.rx, ch.rz) * SKYLIGHT_SHARE,
  }));
}

/** One exit ramp per chamber, heading sideways round the mesa centre. */
function makeExits(chambers: Chamber[], lay: Layout, rng: Rng): Exit[] {
  return chambers.map((ch) => {
    const a = Math.atan2(ch.z - lay.cz, ch.x - lay.cx) + Math.PI / 2 + rng.range(-0.3, 0.3);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const start = Math.min(ch.rx, ch.rz) * 0.4;
    return { x: ch.x, z: ch.z, floor: ch.floor, dx, dz, start };
  });
}

/** Bearings of the wide cliff ramps, evenly spread. */
function makeRamps(c: StyleConfig, rng: Rng): number[] {
  const n = 4 + extraFeatures(c.nx, c.nz, 3);
  const a0 = rng.range(0, Math.PI * 2);
  return Array.from({ length: n }, (_, i) => a0 + (i * Math.PI * 2) / n + rng.range(-0.2, 0.2));
}

/**
 * A flat-topped mesa (about 7.5 m above the sea) with rocky cliffs broken by wide ramps down to a
 * low sandy shelf, hollowed by 2-3 chambers joined by tunnels. Each chamber is mostly open to the
 * sky, has an overhanging rim and a ramp up to the top, so no floor is cut off from a lob.
 */
export const cavernsStyle: TerrainStyleImpl = {
  prepare(c, noise, rng): StyleField {
    const cs = c.cellSize;
    const lay: Layout = {
      cx: ((c.nx - 1) / 2) * cs,
      cz: ((c.nz - 1) / 2) * cs,
      cliff: (Math.min(c.nx, c.nz) / 2) * cs * 0.6,
    };
    const chambers = makeChambers(c, lay, rng);
    const bumps = makeBumps(c.nx, c.nz, lay, chambers, rng);
    const tier = rng.range(0, Math.PI * 2);
    const M = buildMesa(c, noise, lay, bumps, tier, makeRamps(c, rng));
    const tunnels = [
      ...chambers.map((ch) => entranceTunnel(c, M, lay, ch, rng)),
      ...linkTunnels(chambers, rng),
    ];
    const shafts = makeShafts(chambers, rng);
    const exits = makeExits(chambers, lay, rng);
    return {
      surface: (x, z) => M.low[z * c.nx + x] as number,
      add: (x, y, z) => mesaSdf(c, M, z * c.nx + x, y),
      carve: openThinRoofs(cs, c.nx, M.T, caveCarver(cs, chambers, tunnels, shafts, exits)),
      material: (x, y, z) => {
        const i = z * c.nx + x;
        if ((M.D[i] as number) > 1.2) return undefined;
        return y * cs < (M.T[i] as number) - TOPSOIL || M.rocky[i] ? MATERIAL_ROCK : undefined;
      },
    };
  },
};
