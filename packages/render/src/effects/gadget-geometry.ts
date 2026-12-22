import * as THREE from 'three';

/** A solid part of a composed gadget model. */
export interface Part {
  geo: THREE.BufferGeometry;
  colour: number;
  /** Position, then Euler rotation (rad). */
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

/** Merges coloured parts into one flat-shaded, vertex-coloured geometry (parts are disposed). */
export function compose(parts: readonly Part[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new THREE.Color();
  for (const p of parts) {
    const geo = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (p.scale) geo.scale(...p.scale);
    if (p.turn) {
      geo.rotateX(p.turn[0]).rotateY(p.turn[1]).rotateZ(p.turn[2]);
    }
    if (p.at) geo.translate(...p.at);
    const pos = geo.getAttribute('position');
    colour.set(p.colour);
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      colours.push(colour.r, colour.g, colour.b);
    }
    if (geo !== p.geo) geo.dispose();
    p.geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  out.computeVertexNormals();
  return out;
}

/** Short cones pointing out from a sphere of `radius`, spread over the surface. */
export function spikes(radius: number, length: number, count: number, colour: number): Part[] {
  const up = new THREE.Vector3(0, 1, 0);
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const dir = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const geo = new THREE.ConeGeometry(length * 0.32, length, 4);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    geo.translate(dir.x * radius, dir.y * radius, dir.z * radius);
    return { geo, colour };
  });
}

const ball = (r: number, detail = 1): THREE.BufferGeometry =>
  new THREE.IcosahedronGeometry(r, detail);

/** Spiky conker husk. */
export function buildConkerGeometry(): THREE.BufferGeometry {
  return compose([{ geo: ball(0.75), colour: 0x6f9a2c }, ...spikes(0.8, 0.45, 14, 0xc7d94a)]);
}

/** Striped egg with a little bell on top. */
export function buildEggGeometry(): THREE.BufferGeometry {
  return compose([
    { geo: ball(0.8), colour: 0xfbf1dc, scale: [1, 1.25, 1] },
    {
      geo: new THREE.TorusGeometry(0.78, 0.09, 4, 16),
      colour: 0xe4533c,
      turn: [Math.PI / 2, 0, 0],
    },
    { geo: ball(0.2, 0), colour: 0xffc83d, at: [0, 1.1, 0] },
  ]);
}

/** A head of lettuce: ruffled leaves around a core. */
export function buildLettuceGeometry(leaf: number, tip: number): THREE.BufferGeometry {
  const leaves: Part[] = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    return {
      geo: ball(0.55, 0),
      colour: i % 2 ? leaf : tip,
      scale: [1, 1, 0.45] as const,
      at: [Math.cos(a) * 0.5, -0.1 + (i % 3) * 0.15, Math.sin(a) * 0.5] as const,
      turn: [0, -a, 0] as const,
    };
  });
  return compose([{ geo: ball(0.6), colour: leaf }, ...leaves]);
}

/** Seed pod: a plump brown capsule with a seam of nubs. */
export function buildPodGeometry(): THREE.BufferGeometry {
  return compose([
    { geo: ball(0.75), colour: 0x8a5a2b, scale: [1, 0.85, 1] },
    ...spikes(0.7, 0.35, 8, 0x5a3418),
  ]);
}

/** Fat green drop. */
export function buildAcidGeometry(): THREE.BufferGeometry {
  return compose([
    { geo: ball(0.75), colour: 0x8fdc2a },
    { geo: new THREE.ConeGeometry(0.55, 1, 8), colour: 0xc4f55a, at: [0, 0.9, 0] },
  ]);
}

/** A swirl of rings, narrow at the bottom. */
export function buildWhirlGeometry(): THREE.BufferGeometry {
  return compose(
    [0.35, 0.55, 0.8, 1].map((r, i) => ({
      geo: new THREE.TorusGeometry(r, 0.12, 4, 12, Math.PI * 1.6),
      colour: i % 2 ? 0xbfeaff : 0x4fb8e8,
      turn: [Math.PI / 2, i * 1.3, 0] as const,
      at: [0, -0.7 + i * 0.45, 0] as const,
    })),
  );
}

/** Pink salt lamp: a chunky crystal on a wooden foot. */
export function buildLampGeometry(): THREE.BufferGeometry {
  return compose([
    {
      geo: new THREE.OctahedronGeometry(0.8, 0),
      colour: 0xff9f8a,
      scale: [1, 1.3, 1],
      at: [0, 0.2, 0],
    },
    { geo: new THREE.CylinderGeometry(0.55, 0.65, 0.35, 8), colour: 0x6b4423, at: [0, -0.85, 0] },
  ]);
}

/** A tiny slug with eye stalks, pointing along +Z. */
export function buildSlugGeometry(): THREE.BufferGeometry {
  const stalk = (x: number): Part[] => [
    { geo: new THREE.CylinderGeometry(0.08, 0.08, 0.6, 5), colour: 0xf3a93c, at: [x, 0.55, 0.8] },
    { geo: ball(0.16, 0), colour: 0x2a1c10, at: [x, 0.9, 0.8] },
  ];
  return compose([
    { geo: ball(0.6), colour: 0xf3a93c, scale: [1, 0.8, 2] },
    ...stalk(-0.25),
    ...stalk(0.25),
  ]);
}
