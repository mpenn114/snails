/** Classic dress-up hats. */
import { ball, box, cyl, lathe, merge, part, ring } from './kit.js';
import * as T from 'three';

/** Tall black top hat with a red band. */
export function topHat(): T.BufferGeometry {
  return merge([
    lathe(
      [
        [0, 0],
        [0.235, 0],
        [0.245, 0.02],
        [0.235, 0.035],
        [0.135, 0.04],
        [0.128, 0.16],
        [0.148, 0.31],
        [0.135, 0.325],
        [0, 0.33],
      ],
      0x2a2440,
    ),
    cyl(0.135, 0.138, 0.055, 0xe0324b, { at: [0, 0.075, 0] }, 24),
    box(0.02, 0.045, 0.05, 0xffd24a, { at: [0.138, 0.075, 0] }),
  ]);
}

/** Striped party cone with a pompom. */
export function partyHat(): T.BufferGeometry {
  const colours = [0xff4f81, 0xffd23f, 0x3fd0ff, 0x9d6bff, 0x58d67a];
  const n = colours.length;
  const h = 0.36;
  const r = 0.16;
  const parts = colours.map((c, i) =>
    cyl(r * (1 - (i + 1) / n) + 0.004, r * (1 - i / n) + 0.004, h / n, c, {
      at: [0, (h / n) * (i + 0.5), 0],
    }),
  );
  return merge([
    ...parts,
    ring(r, 0.022, 0xffffff, { at: [0, 0.012, 0] }),
    ball(0.055, 0xfff6e4, { at: [0, h + 0.03, 0] }),
  ]);
}

/** Golden crown with jewelled points. */
export function crown(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [
    lathe(
      [
        [0.15, 0],
        [0.175, 0.01],
        [0.172, 0.1],
        [0.158, 0.1],
        [0.14, 0.01],
      ],
      0xffc82e,
    ),
    ring(0.172, 0.016, 0xffe37a, { at: [0, 0.015, 0] }),
  ];
  const gems = [0xe5283f, 0x2f8cff, 0x35c46a];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at = (r: number, y: number): [number, number, number] => [
      Math.cos(a) * r,
      y,
      Math.sin(a) * r,
    ];
    parts.push(cyl(0.004, 0.05, 0.12, 0xffc82e, { at: at(0.162, 0.15), rot: [0, -a, 0] }, 4));
    parts.push(ball(0.022, 0xffe37a, { at: at(0.162, 0.215) }, 8));
    parts.push(ball(0.028, gems[i % 3]!, { at: at(0.176, 0.055), scale: [1, 1, 1] }, 8));
  }
  return merge(parts);
}

/** Pirate tricorn with a skull badge. */
export function pirate(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [
    lathe(
      [
        [0, 0],
        [0.17, 0],
        [0.16, 0.1],
        [0.11, 0.17],
        [0, 0.19],
      ],
      0x2c2236,
    ),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const x = Math.cos(a) * 0.155;
    const z = Math.sin(a) * 0.155;
    parts.push(
      part(
        new T.CylinderGeometry(0.155, 0.155, 0.022, 14, 1, false, -Math.PI / 2, Math.PI),
        0x2c2236,
        {
          at: [x, 0.055, z],
          rot: [0, Math.PI / 2 - a, 0],
          scale: [1, 1, 0.55],
        },
      ),
    );
    parts.push(
      cyl(
        0.01,
        0.01,
        0.27,
        0xffc82e,
        { at: [x * 1.25, 0.075, z * 1.25], rot: [Math.PI / 2, -a, 0] },
        6,
      ),
    );
  }
  parts.push(ball(0.04, 0xf5efe0, { at: [0.168, 0.11, 0] }));
  parts.push(box(0.012, 0.014, 0.11, 0xf5efe0, { at: [0.172, 0.085, 0], rot: [0.5, 0, 0] }));
  parts.push(box(0.012, 0.014, 0.11, 0xf5efe0, { at: [0.172, 0.085, 0], rot: [-0.5, 0, 0] }));
  parts.push(ball(0.009, 0x2c2236, { at: [0.206, 0.115, 0.016] }, 6));
  parts.push(ball(0.009, 0x2c2236, { at: [0.206, 0.115, -0.016] }, 6));
  return merge(parts);
}

/** Puffy white chef's toque. */
export function chef(): T.BufferGeometry {
  const parts = [cyl(0.14, 0.135, 0.15, 0xfdfbf5, { at: [0, 0.075, 0] })];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(ball(0.095, 0xffffff, { at: [Math.cos(a) * 0.085, 0.19, Math.sin(a) * 0.085] }));
  }
  parts.push(ball(0.12, 0xffffff, { at: [0, 0.225, 0] }, 16));
  parts.push(ring(0.137, 0.01, 0xd9d6cf, { at: [0, 0.012, 0] }));
  return merge(parts);
}

/** Black mortarboard with a golden tassel. */
export function graduation(): T.BufferGeometry {
  return merge([
    cyl(0.135, 0.165, 0.11, 0x26223a, { at: [0, 0.05, 0] }),
    box(0.38, 0.028, 0.38, 0x2f2a48, { at: [0, 0.118, 0], rot: [0, Math.PI / 4 - 0.5, 0] }),
    ball(0.028, 0xffc82e, { at: [0, 0.14, 0] }),
    cyl(
      0.006,
      0.006,
      0.2,
      0xffc82e,
      { at: [0.04, 0.138, 0.09], rot: [Math.PI / 2 - 0.05, 0, -0.42] },
      6,
    ),
    cyl(0.01, 0.01, 0.1, 0xffc82e, { at: [0.08, 0.09, 0.19] }, 6),
    cyl(0.016, 0.036, 0.075, 0xffb000, { at: [0.08, 0.015, 0.19] }, 8),
  ]);
}

/** Tan cowboy hat with a curled brim and band. */
export function cowboy(): T.BufferGeometry {
  const brim = new T.CylinderGeometry(0.27, 0.27, 0.022, 32, 1);
  const pos = brim.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) / 0.27;
    pos.setY(i, pos.getY(i) + 0.11 * z ** 4);
  }
  brim.scale(1, 1, 0.95);
  brim.computeVertexNormals();
  return merge([
    part(brim, 0xb87333, { at: [0, 0.02, 0] }),
    lathe(
      [
        [0.15, 0],
        [0.135, 0.13],
        [0.1, 0.19],
        [0.05, 0.17],
        [0, 0.155],
      ],
      0xc8843f,
    ),
    cyl(0.146, 0.151, 0.045, 0x5a3218, { at: [0, 0.052, 0] }, 24),
    ball(0.022, 0xffd24a, { at: [0.15, 0.052, 0] }, 8),
  ]);
}
