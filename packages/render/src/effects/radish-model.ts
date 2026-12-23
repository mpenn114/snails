import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PALETTE } from '../style/palette.js';

/** Longest fuse the swelling is scaled to, seconds. */
const FULL_FUSE = 5;
const SKIN = 0xd92f45;
const LEAF = 0x4fae3a;

function painted(geo: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  if (flat !== geo) geo.dispose();
  flat.deleteAttribute('uv');
  const c = new THREE.Color(colour);
  const count = flat.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colours, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return flat;
}

/** A fat radish with a leafy top, radius about 1 (vertex coloured). */
export function buildRadishGeometry(): THREE.BufferGeometry {
  const parts = [
    painted(new THREE.IcosahedronGeometry(1, 2).scale(1, 0.9, 1), SKIN),
    painted(new THREE.ConeGeometry(0.5, 0.8, 8).rotateX(Math.PI).translate(0, -0.95, 0), 0xf4efe6),
  ];
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.IcosahedronGeometry(0.55, 1)
      .scale(0.45, 1.3, 0.2)
      .translate(0, 0.65, 0)
      .rotateZ(0.6)
      .rotateY((i / 4) * Math.PI * 2)
      .translate(0, 0.75, 0);
    parts.push(painted(leaf, LEAF));
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** The planted radish: model, burning fuse and the swell and flash of the last seconds. */
export class RadishFactory {
  private readonly geo = buildRadishGeometry();
  private readonly fuseGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6).translate(0, 0.4, 0);
  private readonly sparkGeo = new THREE.IcosahedronGeometry(0.22, 1);
  private readonly fuseMat = new THREE.MeshBasicMaterial({ color: PALETTE.uiInk });
  private readonly sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd23a });

  /** A new radish; give it to {@link RadishFactory.animate} every frame. */
  create(): THREE.Group {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      this.geo,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    );
    body.castShadow = true;
    const fuse = new THREE.Mesh(this.fuseGeo, this.fuseMat);
    fuse.position.set(0.45, 0.8, 0);
    fuse.rotation.z = -0.5;
    const spark = new THREE.Mesh(this.sparkGeo, this.sparkMat);
    root.add(body, fuse, spark);
    return root;
  }

  /** Swells and flashes faster as `secondsLeft` runs out; the fuse burns down. */
  animate(root: THREE.Group, secondsLeft: number, clock: number): void {
    const burnt = 1 - Math.min(1, Math.max(0, secondsLeft / FULL_FUSE));
    const [body, fuse, spark] = root.children as [THREE.Mesh, THREE.Mesh, THREE.Mesh];
    // Phase speeds up with the burn, so blinking goes from about 1 to 5 per second.
    const beat = Math.abs(Math.sin(clock * (3 + 14 * burnt * burnt)));
    root.scale.setScalar(0.75 * (1 + 0.35 * burnt + 0.1 * burnt * beat));
    const glow = beat > 0.75 ? 0.2 + 0.4 * burnt : 0;
    (body.material as THREE.MeshLambertMaterial).emissive.setRGB(glow, glow * 0.6, glow * 0.2);
    fuse.scale.y = 1 - 0.8 * burnt;
    const tip = 0.8 * fuse.scale.y;
    spark.position.set(0.45 + Math.sin(0.5) * tip, 0.8 + Math.cos(0.5) * tip, 0);
    spark.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(clock * 37)));
  }

  /** Frees the materials of one radish. */
  release(root: THREE.Group): void {
    ((root.children[0] as THREE.Mesh).material as THREE.Material).dispose();
    root.removeFromParent();
  }

  /** Frees shared geometry and materials. */
  dispose(): void {
    this.geo.dispose();
    this.fuseGeo.dispose();
    this.sparkGeo.dispose();
    this.fuseMat.dispose();
    this.sparkMat.dispose();
  }
}
