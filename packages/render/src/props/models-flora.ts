/** Code-built plants at snail scale: grass, clover, mushrooms, daisies, dandelions, leaves. */
import * as THREE from 'three';
import { blade, merge, part, stem } from './geometry-kit.js';

const TAU = Math.PI * 2;

/**
 * A grass tuft: curved tapering blades, vertex colours from shaded root to bright tip (the
 * instance colour supplies the hue). Normals point up so tufts light like the ground they stand on.
 */
export function grassTuft(blades = 7): THREE.BufferGeometry {
  const v: number[] = [];
  const col: number[] = [];
  const shade = [0.78, 1.12, 1.5];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * TAU + (b % 2) * 0.5;
    const r = 0.05 + 0.13 * ((b * 7) % 5) * 0.25;
    const h = 0.24 + 0.2 * (((b * 3) % 7) / 6);
    const lean = 0.1 + 0.14 * (((b * 5) % 4) / 3);
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const at = (t: number, side: number): number[] => {
      const w = 0.04 * (1 - t) * side;
      const d = r + lean * t * t;
      return [cx * d - cz * w, h * t * (1 - 0.15 * t), cz * d + cx * w];
    };
    const tri = (pts: number[][], lv: number[]): void => {
      for (const order of [
        [0, 1, 2],
        [0, 2, 1],
      ]) {
        for (const i of order) {
          v.push(...(pts[i] as number[]));
          const s = shade[lv[i] as number] as number;
          col.push(s, s, s);
        }
      }
    };
    tri([at(0, -1), at(0, 1), at(0.55, 1)], [0, 0, 1]);
    tri([at(0, -1), at(0.55, 1), at(0.55, -1)], [0, 1, 1]);
    tri([at(0.55, -1), at(0.55, 1), at(1, 0)], [1, 1, 2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const normals = new Float32Array(v.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return g;
}

/** A clover patch: three-lobed leaves on short stalks (tinted by the instance colour). */
export function clover(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spots: [number, number, number][] = [
    [0, 0.2, 0],
    [0.17, 0.13, 0.07],
    [-0.11, 0.15, 0.15],
    [-0.08, 0.11, -0.17],
  ];
  spots.forEach(([x, y, z], i) => {
    parts.push(
      stem(
        [
          [x * 0.3, 0, z * 0.3],
          [x, y, z],
        ],
        0.012,
        0.01,
        0x8fbf70,
        3,
      ),
    );
    for (let l = 0; l < 3; l++) {
      const rot: [number, number, number] = [0, (l * TAU) / 3 + i, 0];
      parts.push(blade(0.12, 0.13, 0.02, 0xffffff, { at: [x, y, z], rot }));
    }
  });
  return merge(parts);
}

/** A toadstool with a domed cap, gill ring and spots. Height about 1.5 m at scale 1. */
export function mushroom(cap: number, spot: number, gill = 0xf3e3c3): THREE.BufferGeometry {
  const profile = [
    [0.001, 0.62],
    [0.56, 0.5],
    [0.78, 0.56],
    [0.72, 0.72],
    [0.5, 0.92],
    [0.24, 1.04],
    [0.001, 1.08],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    stem(
      [
        [0, -0.05, 0],
        [0.04, 0.35, 0],
        [0.02, 0.75, 0],
      ],
      0.2,
      0.13,
      0xf1e2c4,
      8,
    ),
    part(new THREE.LatheGeometry(profile, 14), (p) => (p.y < 0.56 ? gill : cap), {
      at: [0, 0.1, 0],
    }),
    part(new THREE.TorusGeometry(0.17, 0.05, 5, 10), 0xe9d5ae, {
      at: [0.03, 0.48, 0],
      rot: [Math.PI / 2, 0, 0],
    }),
  ];
  const dots: [number, number, number][] = [
    [0.55, 0.3, 0.13],
    [0.45, 1.9, 0.1],
    [0.62, 3.0, 0.11],
    [0.3, 4.4, 0.12],
    [0.58, 5.3, 0.09],
    [0.05, 0.4, 0.14],
  ];
  for (const [r, a, size] of dots) {
    const y = 1.18 - r * r * 0.82;
    const s = new THREE.IcosahedronGeometry(size, 1);
    parts.push(
      part(s, spot, {
        scale: [1, 0.35, 1],
        rot: [Math.sin(a) * r * 0.85, 0, -Math.cos(a) * r * 0.85],
        at: [Math.cos(a) * r, y, Math.sin(a) * r],
      }),
    );
  }
  return merge(parts);
}

/** A daisy on a bent stalk with a ring of petals and two leaves. */
export function daisy(petal = 0xfffaf0, heart = 0xffbe2e): THREE.BufferGeometry {
  const top: [number, number, number] = [0.14, 0.95, 0];
  const parts = [
    stem([[0, -0.05, 0], [0.03, 0.5, 0], top], 0.04, 0.03, 0x5f9a3a),
    part(new THREE.IcosahedronGeometry(0.14, 1), heart, {
      at: [top[0], top[1] + 0.04, 0],
      scale: [1, 0.6, 1],
    }),
    blade(0.5, 0.2, 0.18, 0x5aa13a, { rot: [0, 0.6, 0] }),
    blade(0.42, 0.18, 0.16, 0x6cb244, { rot: [0, 3.6, 0] }),
  ];
  for (let i = 0; i < 13; i++) {
    const rot: [number, number, number] = [0, (i / 13) * TAU, 0];
    parts.push(blade(0.4, 0.14, i % 2 ? 0.05 : 0.08, petal, { at: top, rot }));
  }
  return merge(parts);
}

/** A dandelion clock: stalk, seed head of fine spokes with fluffy tips, rosette leaves. */
export function dandelion(): THREE.BufferGeometry {
  const head = new THREE.Vector3(-0.08, 1.45, 0);
  const parts = [
    stem(
      [
        [0, -0.05, 0],
        [0.06, 0.8, 0],
        [head.x, head.y, 0],
      ],
      0.04,
      0.025,
      0x86a84a,
    ),
    part(new THREE.IcosahedronGeometry(0.09, 0), 0xb9a468, { at: [head.x, head.y, 0] }),
  ];
  const ico = new THREE.IcosahedronGeometry(1, 1).getAttribute('position');
  const seen = new Set<string>();
  for (let i = 0; i < ico.count; i++) {
    const d = new THREE.Vector3().fromBufferAttribute(ico, i).normalize();
    const key = `${d.x.toFixed(2)},${d.y.toFixed(2)},${d.z.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tip = d.clone().multiplyScalar(0.34).add(head);
    parts.push(
      stem(
        [
          [head.x, head.y, 0],
          [tip.x, tip.y, tip.z],
        ],
        0.006,
        0.005,
        0xf4f1e6,
        3,
      ),
    );
    parts.push(
      part(new THREE.TetrahedronGeometry(0.055), 0xfffdf4, {
        at: [tip.x, tip.y, tip.z],
        rot: [i, i * 2, 0],
      }),
    );
  }
  for (let i = 0; i < 5; i++) {
    parts.push(blade(0.55, 0.16, 0.12, i % 2 ? 0x5a9a38 : 0x6bae40, { rot: [0, i * 1.3, 0] }));
  }
  return merge(parts);
}

/** A curled fallen leaf with a midrib (tint with vertex colour; lies on the ground). */
export function fallenLeaf(main: number, rib: number): THREE.BufferGeometry {
  return merge([
    blade(1.15, 0.7, 0.14, main, { at: [-0.55, 0.03, 0] }),
    stem(
      [
        [-0.78, 0.03, 0],
        [-0.2, 0.13, 0],
        [0.45, 0.17, 0],
      ],
      0.025,
      0.008,
      rib,
      4,
    ),
  ]);
}
