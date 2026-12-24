/** Larger than any node id. */
const NO_NODE = 0x7fffffff;

/**
 * Flags the columns that still have something to join within `reach` cells: those whose window
 * (both ways along x, forward along z) holds nodes of more than one set. In the other columns
 * every pair is already joined, so linking them would change nothing; most of a map is like that.
 */
export function mixedColumns(
  nx: number,
  nz: number,
  colStart: Int32Array,
  setOf: (node: number) => number,
  reach: number,
): Uint8Array {
  const n = nx * nz;
  const rowLo = new Int32Array(n).fill(NO_NODE);
  const rowHi = new Int32Array(n).fill(-1);
  const lo = new Int32Array(n).fill(NO_NODE);
  const hi = new Int32Array(n).fill(-1);
  for (let c = 0; c < n; c++) {
    const end = colStart[c + 1] as number;
    for (let i = colStart[c] as number; i < end; i++) {
      const r = setOf(i);
      rowLo[c] = Math.min(rowLo[c] as number, r);
      rowHi[c] = Math.max(rowHi[c] as number, r);
    }
  }
  spread(rowLo, rowHi, lo, hi, nx, 1, -reach, reach);
  rowLo.set(lo);
  rowHi.set(hi);
  // Columns without nodes keep lo above hi, so they are never flagged.
  lo.fill(NO_NODE);
  hi.fill(-1);
  spread(rowLo, rowHi, lo, hi, nz, nx, 0, reach, colStart);
  const out = new Uint8Array(n);
  for (let c = 0; c < n; c++) out[c] = (lo[c] as number) < (hi[c] as number) ? 1 : 0;
  return out;
}

/** Folds the min/max of the entries `from..to` steps away along lines of `len` cells into lo/hi. */
function spread(
  inLo: Int32Array,
  inHi: Int32Array,
  lo: Int32Array,
  hi: Int32Array,
  len: number,
  stride: number,
  from: number,
  to: number,
  used: Int32Array | null = null,
): void {
  // Walk line by line (no division per cell): this runs for every analysis of every trial ramp.
  const lines = inLo.length / len;
  for (let line = 0; line < lines; line++) {
    const start = stride === 1 ? line * len : line;
    for (let at = 0; at < len; at++) {
      const c = start + at * stride;
      // The second pass only has to answer for columns that hold nodes.
      if (used !== null && used[c] === used[c + 1]) continue;
      const first = at + from > 0 ? at + from : 0;
      const last = at + to < len - 1 ? at + to : len - 1;
      let a = NO_NODE;
      let b = -1;
      for (let k = start + first * stride, end = start + last * stride; k <= end; k += stride) {
        const l = inLo[k] as number;
        const h = inHi[k] as number;
        if (l < a) a = l;
        if (h > b) b = h;
      }
      lo[c] = a;
      hi[c] = b;
    }
  }
}
