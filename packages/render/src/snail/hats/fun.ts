/** Playful hats and accessories. */
import * as T from 'three';
import { ball, box, cyl, lathe, merge, part, ring } from './kit.js';

/** Horned viking helmet. */
export function viking(): T.BufferGeometry {
  const parts = [
    lathe(
      [
        [0.19, 0],
        [0.18, 0.08],
        [0.13, 0.16],
        [0.06, 0.2],
        [0, 0.21],
      ],
      0x9aa6b8,
    ),
    ring(0.188, 0.022, 0x8a5a2b, { at: [0, 0.015, 0] }),
    ball(0.03, 0xffc82e, { at: [0, 0.215, 0] }),
    box(0.022, 0.11, 0.04, 0x8a5a2b, { at: [0.182, 0.06, 0] }),
  ];
  for (const s of [1, -1]) {
    const horn = 0xfff3d0;
    parts.push(cyl(0.064, 0.08, 0.11, horn, { at: [0, 0.1, s * 0.215], rot: [s * 1.2, 0, 0] }, 12));
    parts.push(
      cyl(0.04, 0.064, 0.13, horn, { at: [0, 0.19, s * 0.29], rot: [s * 0.45, 0, 0] }, 12),
    );
    parts.push(
      cyl(0.002, 0.04, 0.12, 0xffc82e, { at: [0, 0.31, s * 0.305], rot: [-s * 0.06, 0, 0] }),
    );
    parts.push(ring(0.062, 0.015, 0x8a5a2b, { at: [0, 0.085, s * 0.195], rot: [s * 1.2, 0, 0] }));
  }
  return merge(parts);
}

/** Knitted beanie with fold and pompom. */
export function beanie(): T.BufferGeometry {
  return merge([
    lathe(
      [
        [0.19, 0],
        [0.19, 0.06],
        [0.165, 0.15],
        [0.1, 0.215],
        [0, 0.235],
      ],
      0x2fb5a8,
    ),
    ring(0.188, 0.038, 0xf5f0dc, { at: [0, 0.035, 0] }),
    ring(0.168, 0.012, 0xf5f0dc, { at: [0, 0.145, 0] }),
    ball(0.075, 0xff7a59, { at: [0, 0.27, 0] }, 16),
  ]);
}

/** A big daisy tucked on the head. */
export function flower(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [
    cyl(0.014, 0.018, 0.1, 0x3f9b3a, { at: [0, 0.05, 0] }, 8),
    ball(0.07, 0x4cb648, { at: [-0.07, 0.02, 0.02], scale: [1.4, 0.3, 0.7] }),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      ball(0.06, i % 2 ? 0xffffff : 0xffeaf2, {
        at: [Math.cos(a) * 0.098, 0.12, Math.sin(a) * 0.098],
        rot: [0, -a, 0],
        scale: [1.45, 0.42, 0.85],
      }),
    );
  }
  parts.push(ball(0.062, 0xffb300, { at: [0, 0.135, 0], scale: [1, 0.7, 1] }, 16));
  // Tip the bloom towards the front so it reads from a low camera.
  const g = merge(parts);
  g.rotateZ(-0.45);
  return g;
}

/** Four-colour propeller cap (the propeller is separate so it can spin). */
export function propellerCap(): T.BufferGeometry {
  const colours = [0xe5283f, 0xffd21f, 0x2f8cff, 0x35c46a];
  const wedges = colours.map((c, i) =>
    part(new T.SphereGeometry(0.175, 8, 8, (i * Math.PI) / 2, Math.PI / 2, 0, Math.PI / 2), c, {
      scale: [1, 0.95, 1],
    }),
  );
  return merge([
    ...wedges,
    cyl(0.1, 0.1, 0.02, 0xe5283f, { at: [0.17, 0.012, 0], scale: [1, 1, 1.1] }),
    ring(0.174, 0.012, 0xffffff, { at: [0, 0.008, 0] }),
    cyl(0.012, 0.016, 0.085, 0xc9ced8, { at: [0, 0.195, 0] }, 8),
  ]);
}

/** The spinning part of {@link propellerCap}, pivot at its hub. */
export function propeller(): T.BufferGeometry {
  return merge([
    ball(0.028, 0xffd21f),
    ball(0.075, 0x2f8cff, { at: [0.09, 0, 0], scale: [1.3, 0.16, 0.6], rot: [0.3, 0, 0] }),
    ball(0.075, 0xe5283f, { at: [-0.09, 0, 0], scale: [1.3, 0.16, 0.6], rot: [-0.3, 0, 0] }),
  ]);
}

/** Starry wizard hat with a bent tip. */
export function wizard(): T.BufferGeometry {
  const parts = [
    lathe(
      [
        [0, 0],
        [0.26, 0],
        [0.265, 0.015],
        [0.155, 0.035],
        [0.1, 0.18],
        [0.062, 0.27],
        [0, 0.27],
      ],
      0x4a3bb5,
    ),
    cyl(0.026, 0.066, 0.12, 0x4a3bb5, { at: [-0.028, 0.305, 0], rot: [0, 0, 0.55] }, 14),
    cyl(0.002, 0.026, 0.09, 0x4a3bb5, { at: [-0.1, 0.34, 0], rot: [0, 0, 1.35] }, 10),
    ball(0.03, 0xffe14a, { at: [-0.15, 0.352, 0] }),
    cyl(0.145, 0.158, 0.035, 0xffc82e, { at: [0, 0.052, 0] }, 24),
  ];
  const stars: [number, number, number][] = [
    [0.125, 0.12, 0.02],
    [0.06, 0.2, 0.07],
    [-0.05, 0.14, -0.11],
    [0.04, 0.12, -0.12],
  ];
  for (const at of stars)
    parts.push(part(new T.OctahedronGeometry(0.026), 0xffe14a, { at, scale: [1, 1.4, 1] }));
  return merge(parts);
}

/** Over-ear headphones with glowing cups. */
export function headphones(): T.BufferGeometry {
  const band = new T.TorusGeometry(0.37, 0.04, 8, 32, Math.PI);
  band.rotateY(Math.PI / 2);
  const parts = [part(band, 0x2d2b3d, { at: [0.08, -0.22, 0] })];
  for (const s of [1, -1]) {
    const at = (z: number): [number, number, number] => [0.08, -0.24, s * z];
    parts.push(cyl(0.115, 0.115, 0.07, 0xff4f81, { at: at(0.372), rot: [Math.PI / 2, 0, 0] }, 24));
    parts.push(cyl(0.07, 0.07, 0.03, 0xfff6e4, { at: at(0.415), rot: [Math.PI / 2, 0, 0] }, 24));
    parts.push(ring(0.095, 0.03, 0x2d2b3d, { at: at(0.34), rot: [Math.PI / 2, 0, 0] }));
  }
  return merge(parts);
}

/** Orange traffic cone. */
export function trafficCone(): T.BufferGeometry {
  return merge([
    box(0.34, 0.035, 0.34, 0xff6a13, { at: [0, 0.015, 0], rot: [0, 0.4, 0] }),
    cyl(0.085, 0.125, 0.11, 0xff6a13, { at: [0, 0.085, 0] }),
    cyl(0.062, 0.085, 0.075, 0xfdfbf5, { at: [0, 0.177, 0] }),
    cyl(0.035, 0.062, 0.09, 0xff6a13, { at: [0, 0.26, 0] }),
    cyl(0.028, 0.035, 0.025, 0xfdfbf5, { at: [0, 0.317, 0] }),
    ball(0.028, 0xff6a13, { at: [0, 0.33, 0] }),
  ]);
}

/** A floating golden halo. */
export function halo(): T.BufferGeometry {
  return merge([ring(0.19, 0.03, 0xffdf55, { at: [0, 0.34, 0], rot: [0.12, 0, 0.1] })]);
}

/** An acorn cap with a curly stalk. */
export function acorn(): T.BufferGeometry {
  const parts = [
    lathe(
      [
        [0.2, 0],
        [0.205, 0.05],
        [0.16, 0.13],
        [0.08, 0.175],
        [0, 0.185],
      ],
      0x8a5a2e,
    ),
    ring(0.198, 0.022, 0x6e4421, { at: [0, 0.012, 0] }),
    cyl(0.018, 0.028, 0.1, 0x6e4421, { at: [-0.01, 0.22, 0], rot: [0, 0, 0.35] }, 8),
  ];
  for (let row = 0; row < 3; row++) {
    const r = [0.19, 0.165, 0.11][row]!;
    const y = [0.055, 0.105, 0.155][row]!;
    const n = 14 - row * 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + row * 0.3;
      parts.push(
        ball(
          0.032,
          row % 2 ? 0xa06a36 : 0x9a6330,
          { at: [Math.cos(a) * r, y, Math.sin(a) * r] },
          6,
        ),
      );
    }
  }
  return merge(parts);
}
