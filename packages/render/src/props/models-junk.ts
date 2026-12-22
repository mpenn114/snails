/** Code-built garden clutter: flowerpots, gnome, watering can, trowel, label, cap, fence, stones. */
import * as THREE from 'three';
import { merge, part, stem } from './geometry-kit.js';

const TERRACOTTA = 0xc8693f;
const TERRACOTTA_DARK = 0x9c4a30;
const RIM = 0xd97d4e;
const HALF = Math.PI / 2;

function lathe(points: readonly (readonly [number, number])[], seg = 16): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    seg,
  );
}

/** A terracotta flowerpot with a rim; `broken` cuts a jagged bite out and tips the rest. */
export function flowerpot(broken = false): THREE.BufferGeometry {
  const profile: [number, number][] = [
    [0.001, 0],
    [0.52, 0],
    [0.72, 1.05],
    [0.86, 1.05],
    [0.88, 1.35],
    [0.76, 1.37],
    [0.7, 1.12],
    [0.62, 0.9],
  ];
  const paint = (p: THREE.Vector3): number =>
    p.y > 1.04 ? RIM : Math.hypot(p.x, p.z) < 0.64 && p.y > 0.85 ? TERRACOTTA_DARK : TERRACOTTA;
  if (!broken) {
    return merge([
      part(lathe(profile), paint),
      part(new THREE.CircleGeometry(0.66, 14), 0x4a3025, { rot: [-HALF, 0, 0], at: [0, 0.96, 0] }),
    ]);
  }
  const shell = lathe(profile, 18);
  const pos = shell.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x);
    if (Math.abs(a) < 1.6) {
      const jag = 0.45 + 0.28 * Math.abs(Math.sin(a * 5.3)) + 0.35 * Math.abs(a / 1.6);
      pos.setY(i, Math.min(v.y, jag));
    }
  }
  const tipped = merge([part(shell, paint)]);
  const inner = tipped.clone();
  inner.scale(0.94, 0.98, 0.94);
  const n = inner.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const shards = [0, 1, 2].map((i) =>
    part(
      new THREE.CylinderGeometry(0.8, 0.7, 0.4, 3, 1, true, i, 0.7),
      i === 1 ? RIM : TERRACOTTA,
      {
        rot: [HALF * 0.92, i * 2.1, 0],
        at: [1.2 + i * 0.22, -0.55, -0.6 + i * 0.55],
      },
    ),
  );
  return merge([tipped, inner, ...shards]);
}

/** A cheerful garden gnome, about 2.3 m tall. */
export function gnome(): THREE.BufferGeometry {
  const skin = 0xf2bd93;
  const coat = 0x3f8f86;
  const parts = [
    part(new THREE.CylinderGeometry(0.34, 0.52, 0.8, 12), coat, { at: [0, 0.62, 0] }, true),
    part(new THREE.TorusGeometry(0.46, 0.07, 6, 16), 0x5a3b22, {
      at: [0, 0.5, 0],
      rot: [HALF, 0, 0],
    }),
    part(new THREE.BoxGeometry(0.18, 0.16, 0.08), 0xf2c14e, { at: [0, 0.5, 0.51] }),
    part(new THREE.SphereGeometry(0.34, 14, 10), skin, { at: [0, 1.28, 0.02] }, true),
    part(new THREE.SphereGeometry(0.1, 8, 6), 0xe59a7c, { at: [0, 1.26, 0.37] }, true),
    part(new THREE.ConeGeometry(0.36, 0.72, 10), 0xfaf4e8, {
      at: [0, 0.86, 0.22],
      rot: [Math.PI, 0, 0],
      scale: [1, 1, 0.65],
    }),
    part(
      new THREE.ConeGeometry(0.4, 1.02, 12),
      0xd4553f,
      { at: [0, 1.98, -0.02], rot: [-0.12, 0, 0] },
      true,
    ),
    part(new THREE.TorusGeometry(0.36, 0.07, 6, 16), 0xb4402f, {
      at: [0, 1.5, 0],
      rot: [HALF, 0, 0],
    }),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      part(new THREE.SphereGeometry(0.045, 6, 5), 0x2a2430, { at: [s * 0.13, 1.36, 0.32] }),
      part(
        new THREE.SphereGeometry(0.2, 10, 8),
        0x6a4326,
        { at: [s * 0.24, 0.12, 0.12], scale: [1, 0.65, 1.35] },
        true,
      ),
      stem(
        [
          [s * 0.34, 0.92, 0],
          [s * 0.56, 0.62, 0.12],
          [s * 0.5, 0.56, 0.34],
        ],
        0.13,
        0.1,
        coat,
        7,
      ),
      part(new THREE.SphereGeometry(0.11, 8, 6), skin, { at: [s * 0.49, 0.56, 0.38] }, true),
    );
  }
  return merge(parts);
}

/** A tin watering can with a long spout, rose and handle. */
export function wateringCan(): THREE.BufferGeometry {
  const body = 0x5aa6a0;
  const trim = 0x3d7f7c;
  const parts = [
    part(new THREE.CylinderGeometry(0.62, 0.66, 1.05, 18), body, { at: [0, 0.55, 0] }, true),
    part(new THREE.TorusGeometry(0.64, 0.05, 6, 20), trim, { at: [0, 0.14, 0], rot: [HALF, 0, 0] }),
    part(new THREE.TorusGeometry(0.62, 0.05, 6, 20), trim, { at: [0, 1.08, 0], rot: [HALF, 0, 0] }),
    part(new THREE.CircleGeometry(0.58, 18), 0x24454a, { at: [0, 1.09, 0], rot: [-HALF, 0, 0] }),
    stem(
      [
        [0.5, 0.3, 0],
        [1.05, 0.75, 0],
        [1.5, 1.3, 0],
      ],
      0.17,
      0.09,
      body,
      9,
    ),
    part(
      new THREE.CylinderGeometry(0.22, 0.1, 0.22, 10),
      trim,
      { at: [1.57, 1.39, 0], rot: [0, 0, -0.7] },
      true,
    ),
    part(new THREE.TorusGeometry(0.46, 0.07, 6, 16, Math.PI), trim, { at: [-0.05, 1.08, 0] }),
    part(new THREE.TorusGeometry(0.34, 0.07, 6, 14, Math.PI), trim, {
      at: [-0.62, 0.62, 0],
      rot: [0, 0, HALF],
    }),
  ];
  return merge(parts);
}

/** A trowel stuck blade-first into the ground, wooden handle in the air. */
export function trowel(): THREE.BufferGeometry {
  const steel = 0xc3ccd4;
  const tool = merge([
    part(new THREE.CylinderGeometry(0.36, 0.03, 0.9, 7, 1, false), steel, {
      at: [0, 0.2, 0],
      scale: [1, 1, 0.22],
    }),
    part(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), 0x8b949d, { at: [0, 0.82, 0] }, true),
    part(new THREE.CylinderGeometry(0.14, 0.11, 0.72, 10), 0xd9963f, { at: [0, 1.36, 0] }, true),
    part(new THREE.SphereGeometry(0.14, 10, 8), 0xb6702c, { at: [0, 1.72, 0] }, true),
    part(new THREE.TorusGeometry(0.12, 0.035, 5, 10), 0x8a3d2c, {
      at: [0, 1.05, 0],
      rot: [HALF, 0, 0],
    }),
  ]);
  tool.rotateZ(0.3);
  return tool;
}

/** A wooden plant label with a little painted carrot. */
export function plantLabel(): THREE.BufferGeometry {
  return merge([
    part(new THREE.BoxGeometry(0.16, 0.9, 0.07), 0xc99a62, { at: [0, 0.35, 0] }),
    part(new THREE.BoxGeometry(0.82, 0.54, 0.09), 0xf3e2bd, { at: [0, 0.96, 0] }),
    part(new THREE.ConeGeometry(0.1, 0.32, 8), 0xe57a2e, {
      at: [-0.08, 0.93, 0.055],
      rot: [0, 0, 2.5],
      scale: [1, 1, 0.2],
    }),
    part(new THREE.ConeGeometry(0.06, 0.16, 5), 0x5c9c3c, {
      at: [0.04, 1.08, 0.055],
      rot: [0, 0, -0.7],
      scale: [1, 1, 0.2],
    }),
    part(new THREE.BoxGeometry(0.22, 0.045, 0.02), 0x6e533c, { at: [0.2, 0.86, 0.05] }),
    part(new THREE.BoxGeometry(0.16, 0.045, 0.02), 0x6e533c, { at: [0.2, 0.76, 0.05] }),
  ]);
}

/** A crimped bottle cap. */
export function bottleCap(colour = 0x3d86c6): THREE.BufferGeometry {
  const skirt = new THREE.CylinderGeometry(0.42, 0.46, 0.16, 36, 1, true);
  const pos = skirt.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = i % 2 ? 1.08 : 0.95;
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  return merge([
    part(skirt, 0xcfd6dd, { at: [0, 0.08, 0] }),
    part(new THREE.CylinderGeometry(0.4, 0.43, 0.06, 18), colour, { at: [0, 0.18, 0] }),
    part(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16), 0xf4f1e8, { at: [0, 0.22, 0] }),
  ]);
}

/** Three weathered pickets joined by a rail, one leaning. */
export function fence(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lean = [0.02, -0.04, 0.16];
  [-0.62, 0, 0.66].forEach((x, i) => {
    const h = i === 2 ? 1.2 : 1.45;
    const wood = i === 1 ? 0xe9dcc2 : 0xf4ead4;
    const plank = merge([
      part(new THREE.BoxGeometry(0.34, h, 0.12), wood, { at: [0, h / 2 - 0.1, 0] }),
      part(new THREE.CylinderGeometry(0.001, 0.241, 0.3, 4), wood, {
        at: [0, h + 0.05, 0],
        rot: [0, 0, 0],
        scale: [1, 1, 0.36],
      }),
    ]);
    plank.rotateZ(lean[i] as number);
    plank.translate(x, 0, 0);
    parts.push(plank);
  });
  parts.push(
    part(new THREE.BoxGeometry(1.85, 0.18, 0.09), 0xd7c6a4, {
      at: [0, 0.82, -0.1],
      rot: [0, 0, 0.02],
    }),
  );
  parts.push(part(new THREE.BoxGeometry(1.85, 0.16, 0.09), 0xcbb894, { at: [0, 0.34, -0.1] }));
  return merge(parts);
}

/** A little heap of rounded pebbles in two tones. */
export function pebbles(light: number, dark: number): THREE.BufferGeometry {
  const spots: [number, number, number, number][] = [
    [0, 0, 0.3, 0],
    [0.42, 0.14, 0.19, 1],
    [-0.22, 0.36, 0.15, 1],
    [-0.36, -0.18, 0.21, 0],
    [0.16, -0.36, 0.11, 1],
  ];
  return merge(
    spots.map(([x, z, r, t], i) =>
      part(new THREE.IcosahedronGeometry(r, 1), t ? dark : light, {
        scale: [1.15, 0.62, 0.95],
        rot: [0, i * 1.7, 0],
        at: [x, r * 0.3, z],
      }),
    ),
  );
}
