/**
 * Tiny surface-nets mesher for smooth organic shapes described by a signed distance function
 * (negative inside). Used to build the snail body once per level of detail; render only.
 */

/** Signed distance function of a solid. */
export type Sdf = (x: number, y: number, z: number) => number;

/** Indexed mesh with exact gradient normals. */
export interface NetMesh {
  positions: number[];
  normals: number[];
  index: number[];
}

/** Box to mesh and cell edge length in metres. */
export interface NetBounds {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  cell: number;
}

/** Central-difference gradient of `sdf` at a point, normalised. */
export function sdfNormal(sdf: Sdf, x: number, y: number, z: number): [number, number, number] {
  const e = 0.004;
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
  const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
  const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const len = Math.hypot(gx, gy, gz) || 1;
  return [gx / len, gy / len, gz / len];
}

interface Grid {
  n: [number, number, number];
  values: Float32Array;
  at: (i: number, j: number, k: number) => number;
  b: NetBounds;
}

function sample(sdf: Sdf, b: NetBounds): Grid {
  const n = [0, 1, 2].map((a) =>
    Math.ceil(((b.max[a] as number) - (b.min[a] as number)) / b.cell + 1),
  ) as [number, number, number];
  const values = new Float32Array(n[0] * n[1] * n[2]);
  const at = (i: number, j: number, k: number): number => i + n[0] * (j + n[1] * k);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) {
        values[at(i, j, k)] = sdf(
          b.min[0] + i * b.cell,
          b.min[1] + j * b.cell,
          b.min[2] + k * b.cell,
        );
      }
  return { n, values, at, b };
}

const CORNERS: readonly (readonly [number, number, number])[] = [0, 1, 2, 3, 4, 5, 6, 7].map(
  (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const,
);
const EDGES: readonly (readonly [number, number])[] = CORNERS.flatMap((_, a) =>
  [1, 2, 4].filter((bit) => (a & bit) === 0).map((bit) => [a, a | bit] as const),
);

/** Mean of the edge crossings of one cell (grid units), or null when the cell is uniform. */
function cellPoint(g: Grid, i: number, j: number, k: number): [number, number, number] | null {
  const v = CORNERS.map((c) => g.values[g.at(i + c[0], j + c[1], k + c[2])] as number);
  const sum: [number, number, number] = [0, 0, 0];
  let count = 0;
  for (const [a, b] of EDGES) {
    const va = v[a] as number;
    const vb = v[b] as number;
    if (va < 0 === vb < 0) continue;
    const t = va / (va - vb);
    const ca = CORNERS[a]!;
    const cb = CORNERS[b]!;
    for (const d of [0, 1, 2] as const) sum[d] += ca[d] + (cb[d] - ca[d]) * t;
    count++;
  }
  return count === 0 ? null : [i + sum[0] / count, j + sum[1] / count, k + sum[2] / count];
}

function addVertex(out: NetMesh, sdf: Sdf, b: NetBounds, p: [number, number, number]): void {
  let [x, y, z] = [0, 1, 2].map((a) => (b.min[a] as number) + p[a]! * b.cell) as [
    number,
    number,
    number,
  ];
  // One Newton step onto the surface keeps the silhouette smooth.
  const d = sdf(x, y, z);
  const n = sdfNormal(sdf, x, y, z);
  const step = Math.max(-b.cell, Math.min(b.cell, d));
  x -= n[0] * step;
  y -= n[1] * step;
  z -= n[2] * step;
  out.positions.push(x, y, z);
  out.normals.push(...sdfNormal(sdf, x, y, z));
}

/** Emits the quads of every grid edge (along `axis`) that crosses the surface. */
function quads(g: Grid, cells: Int32Array, out: NetMesh, axis: 0 | 1 | 2): void {
  const u = (axis + 1) % 3;
  const v = (axis + 2) % 3;
  const cid = (p: number[]): number => cells[g.at(p[0]!, p[1]!, p[2]!)] as number;
  for (let k = 0; k < g.n[2] - 1; k++)
    for (let j = 0; j < g.n[1] - 1; j++)
      for (let i = 0; i < g.n[0] - 1; i++) {
        const p = [i, j, k];
        if (p[u]! < 1 || p[v]! < 1) continue;
        const q = p.slice();
        q[axis]! += 1;
        const a = g.values[g.at(i, j, k)]! < 0;
        if (a === g.values[g.at(q[0]!, q[1]!, q[2]!)]! < 0) continue;
        const ring = [
          [1, 1],
          [0, 1],
          [0, 0],
          [1, 0],
        ].map(([du, dv]) => {
          const c = p.slice();
          c[u]! -= du!;
          c[v]! -= dv!;
          return cid(c);
        });
        const [r0, r1, r2, r3] = ring as [number, number, number, number];
        if (a) out.index.push(r0, r1, r2, r0, r2, r3);
        else out.index.push(r0, r2, r1, r0, r3, r2);
      }
}

/** Meshes the zero surface of `sdf` inside `bounds` (the box must enclose the solid). */
export function surfaceNets(sdf: Sdf, bounds: NetBounds): NetMesh {
  const g = sample(sdf, bounds);
  const cells = new Int32Array(g.values.length).fill(-1);
  const out: NetMesh = { positions: [], normals: [], index: [] };
  for (let k = 0; k < g.n[2] - 1; k++)
    for (let j = 0; j < g.n[1] - 1; j++)
      for (let i = 0; i < g.n[0] - 1; i++) {
        const p = cellPoint(g, i, j, k);
        if (!p) continue;
        cells[g.at(i, j, k)] = out.positions.length / 3;
        addVertex(out, sdf, bounds, p);
      }
  for (const axis of [0, 1, 2] as const) quads(g, cells, out, axis);
  return out;
}
