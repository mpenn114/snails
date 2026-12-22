import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  LABEL_MAX_SCALE,
  LABEL_MIN_SCALE,
  LABEL_REF_DISTANCE,
  SnailLayer,
  labelScaleForDistance,
} from './snail-layer.js';
import { paletteColour, resolveTeamColour, type SnailView } from './snail-view.js';

const view = (id: string, over: Partial<SnailView> = {}): SnailView => ({
  id,
  teamId: 't0',
  teamIndex: 0,
  colour: 0xff0000,
  position: { x: 1, y: 2, z: 3 },
  facing: 0,
  health: 50,
  maxHealth: 100,
  alive: true,
  name: id,
  isActive: false,
  ...over,
});

const makeLayer = (): { layer: SnailLayer; made: THREE.Texture[] } => {
  const made: THREE.Texture[] = [];
  const layer = new SnailLayer({
    labelFactory: () => {
      const t = new THREE.Texture();
      made.push(t);
      return t;
    },
  });
  return { layer, made };
};

describe('SnailLayer', () => {
  it('creates, updates and removes by id', () => {
    const { layer } = makeLayer();
    layer.sync([view('a'), view('b')]);
    expect(layer.size).toBe(2);
    expect(layer.group.children).toHaveLength(2);
    const a = layer.get('a');
    layer.sync([view('a', { position: { x: 9, y: 8, z: 7 } })]);
    expect(layer.get('a')).toBe(a);
    expect(a?.group.position.toArray()).toEqual([9, 8, 7]);
    expect(layer.get('b')).toBeUndefined();
    expect(layer.group.children).toHaveLength(1);
  });

  it('tints per team colour and applies facing', () => {
    const { layer } = makeLayer();
    layer.sync([
      view('a', { colour: 0x00ff00, facing: Math.PI / 2 }),
      view('b', { colour: 0x0000ff }),
    ]);
    expect(layer.get('a')?.colour).toBe(0x00ff00);
    expect(layer.get('b')?.colour).toBe(0x0000ff);
    expect(layer.get('a')?.bodyGroup.rotation.y).toBeCloseTo(Math.PI / 2);
  });

  it('scales the health bar and shows highlight for active snail', () => {
    const { layer } = makeLayer();
    layer.sync([view('a', { health: 25, isActive: true })]);
    const m = layer.get('a');
    expect(m?.healthFraction).toBeCloseTo(0.25);
    expect(m?.highlight.visible).toBe(true);
    layer.sync([view('a', { health: 500 })]);
    expect(m?.healthFraction).toBe(1);
    expect(m?.highlight.visible).toBe(false);
  });

  it('shows only the shell when first seen dead, with cracks and no flag', () => {
    const { layer } = makeLayer();
    layer.sync([view('a', { alive: false, health: 0 })]);
    const m = layer.get('a');
    expect(m?.deathPhase).toBe('dead');
    expect(m?.rig.body.visible).toBe(false);
    expect(m?.rig.shell.visible).toBe(true);
    expect(m?.nameTag.visible).toBe(false);
    expect(m?.barGroup.visible).toBe(false);
    expect(m?.roughness).toBeGreaterThanOrEqual(0.75);
  });

  it('plays the death sequence for a watched death then leaves the shell and a flower', () => {
    const { layer } = makeLayer();
    layer.sync([view('a')], 0.1);
    layer.sync([view('a', { alive: false, health: 0 })], 0.1);
    const m = layer.get('a');
    expect(m?.deathPhase).toBe('dying');
    expect(m?.rig.body.visible).toBe(true);
    layer.sync([view('a', { alive: false, health: 0 })], 1);
    expect(m?.deathPhase).toBe('dead');
    expect(m?.rig.body.visible).toBe(false);
    expect(layer.group.children.some((c) => c.name === 'elimination-flower')).toBe(true);
  });

  it('floats a drowned shell on the water', () => {
    const { layer } = makeLayer();
    layer.setWaterLevel(0);
    layer.sync([view('a', { alive: false, health: 0, position: { x: 0, y: -2, z: 0 } })], 0);
    layer.sync([view('a', { alive: false, health: 0, position: { x: 0, y: -2, z: 0 } })], 0.1);
    expect(layer.get('a')?.bodyGroup.position.y).toBeGreaterThan(1.5);
  });

  it('only recreates the label texture when the name changes', () => {
    const { layer, made } = makeLayer();
    layer.sync([view('a')]);
    layer.sync([view('a')]);
    expect(made).toHaveLength(1);
    layer.sync([view('a', { name: 'zed' })]);
    expect(made).toHaveLength(2);
  });

  it('updater syncs from state and ignores null', () => {
    const selectViews = vi.fn(() => [view('x')]);
    const l = new SnailLayer({ labelFactory: () => new THREE.Texture(), selectViews });
    l.updater(0.016, null);
    expect(l.size).toBe(0);
    l.updater(0.016, { snapshot: {} as never, alpha: 0 });
    expect(l.size).toBe(1);
    l.dispose();
  });

  it('re-faces and re-scales bars at render time when the camera moves after sync', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera();
    layer.setCamera(cam);
    layer.sync([view('a')]);
    cam.position.set(0, 0, 1e4);
    cam.quaternion.setFromEuler(new THREE.Euler(0.3, 1, 0));
    const bar = layer.get('a')!.barGroup;
    bar.updateMatrixWorld(true);
    expect(bar.quaternion.equals(cam.quaternion)).toBe(true);
    expect(bar.scale.x).toBe(LABEL_MAX_SCALE);
  });

  it('billboards bars toward the camera', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera();
    cam.quaternion.setFromEuler(new THREE.Euler(0, 1, 0));
    layer.setCamera(cam);
    layer.sync([view('a')]);
    expect(layer.get('a')?.barGroup.quaternion.equals(cam.quaternion)).toBe(true);
  });

  it('declutters overlapping name tags, keeping the nearer one visible', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    cam.position.set(0, 2, 0);
    cam.lookAt(0, 2, -50);
    layer.setCamera(cam);
    const at = (z: number) => ({ position: { x: 0, y: 0, z }, isActive: true });
    layer.sync([view('far', at(-40)), view('near', at(-10))]);
    const far = layer.get('far')!.nameTag;
    const near = layer.get('near')!.nameTag;
    expect(near.visible).toBe(true);
    expect(near.position.y).toBeLessThan(far.position.y + 100);
    expect(far.visible === false || far.position.y > near.position.y).toBe(true);
  });

  it('separates the bars of snails standing together, and the lift survives re-billboarding', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
    cam.position.set(0, 2, 8);
    cam.lookAt(0, 2, 0);
    layer.setCamera(cam);
    layer.sync([
      view('a', { position: { x: 0, y: 0, z: 0 } }),
      view('b', { position: { x: 0.3, y: 0, z: 0.2 } }),
    ]);
    const a = layer.get('a')!;
    const b = layer.get('b')!;
    // Exactly one bar (halo, frame, track, drain chunk, fill, number, pip outline, pip, plus the
    // active arrow) and one name tag per snail.
    for (let i = 0; i < 3; i++) layer.sync([view('a', { position: { x: 0, y: 0, z: 0 } })]);
    expect(a.barGroup.children).toHaveLength(9);
    expect(a.group.children.filter((o) => o === a.nameTag)).toHaveLength(1);
    layer.sync([
      view('a', { position: { x: 0, y: 0, z: 0 } }),
      view('b', { position: { x: 0.3, y: 0, z: 0.2 } }),
    ]);
    expect(b.group).not.toBe(a.group);
    // The render-time billboard (matrix update) must not undo the declutter lift.
    a.barGroup.updateMatrixWorld(true);
    b.barGroup.updateMatrixWorld(true);
    const near = a.labelLift === 0 ? a : b;
    const far = near === a ? b : a;
    expect(near.labelLift).toBe(0);
    expect(far.labelLift).toBeGreaterThan(0);
    expect(far.barGroup.position.y - near.barGroup.position.y).toBeGreaterThanOrEqual(
      0.5 * far.labelScale - 1e-6,
    );
  });

  it('re-declutters at render time when the camera moves after update', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera(50, 1.6, 0.1, 500);
    // Stale pose at update time: far apart in screen space from here.
    cam.position.set(30, 2, 0);
    cam.lookAt(0, 2, 0);
    layer.setCamera(cam);
    const views = [
      view('a', { position: { x: 0, y: 0, z: 0 } }),
      view('b', { position: { x: 0.3, y: 0, z: 0.2 } }),
    ];
    layer.sync(views);
    cam.position.set(0, 2, 8);
    cam.lookAt(0, 2, 0);
    layer.get('a')!.barGroup.updateMatrixWorld(true);
    layer.get('b')!.barGroup.updateMatrixWorld(true);
    expect(layer.get('a')!.labelLift + layer.get('b')!.labelLift).toBeGreaterThan(0);
  });

  it('toggles shadow casting on existing meshes', () => {
    const { layer } = makeLayer();
    layer.sync([view('a')]);
    const body = layer.get('a')!.rig.body;
    expect(body.castShadow).toBe(false);
    layer.setShadows(true);
    expect(body.castShadow).toBe(true);
    layer.setShadows(false);
    expect(body.castShadow).toBe(false);
  });

  it('disposes meshes, shared assets and textures', () => {
    const { layer, made } = makeLayer();
    layer.sync([view('a'), view('b')]);
    const spy = vi.spyOn(made[0] as THREE.Texture, 'dispose');
    const root = new THREE.Group();
    root.add(layer.group);
    layer.dispose();
    expect(spy).toHaveBeenCalled();
    expect(layer.size).toBe(0);
    expect(root.children).toHaveLength(0);
  });
});

describe('team colours', () => {
  it('parses CSS colours and falls back to the palette', () => {
    expect(resolveTeamColour('#ff0000', 3)).toBe(0xff0000);
    expect(resolveTeamColour(undefined, 1)).toBe(paletteColour(1));
    expect(paletteColour(8)).toBe(paletteColour(0));
    expect(paletteColour(0)).not.toBe(paletteColour(1));
  });
});

describe('label scaling', () => {
  it('keeps base size up close, grows with distance and caps', () => {
    expect(labelScaleForDistance(0.1)).toBe(LABEL_MIN_SCALE);
    expect(labelScaleForDistance(LABEL_REF_DISTANCE)).toBeCloseTo(1);
    expect(labelScaleForDistance(LABEL_REF_DISTANCE * 2)).toBeCloseTo(2);
    expect(labelScaleForDistance(1e6)).toBe(LABEL_MAX_SCALE);
  });
  it('colours the bar frame and pip by team, shapes pips by slot, halos the active snail', () => {
    const { layer } = makeLayer();
    layer.sync([
      view('a', { teamIndex: 0, colour: 0x112233, isActive: true }),
      view('b', { teamIndex: 1, colour: 0x445566, isActive: false, health: 20 }),
    ]);
    const a = layer.get('a')!;
    const b = layer.get('b')!;
    expect((a.pip.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0x112233);
    expect(a.pip.geometry).not.toBe(b.pip.geometry);
    expect(a.barHalo.visible).toBe(true);
    expect(b.barHalo.visible).toBe(false);
    expect((b.barFill.material as THREE.MeshBasicMaterial).color.getHex()).not.toBe(
      (a.barFill.material as THREE.MeshBasicMaterial).color.getHex(),
    );
  });
  it('scales tag and bar of far snails', () => {
    const { layer } = makeLayer();
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(1, 2, 87);
    layer.setCamera(cam);
    layer.sync([view('a')]);
    expect(layer.get('a')?.barGroup.scale.x).toBeCloseTo(LABEL_MAX_SCALE);
  });

  it.each([true, false])('sets snail body castShadow to %s, never on labels or bars', (on) => {
    const layer = new SnailLayer({
      labelFactory: () => new THREE.Texture(),
      shadows: on,
    });
    layer.sync([view('a')]);
    const mesh = layer.group.children[0]!;
    const cast: boolean[] = [];
    mesh.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) cast.push(o.castShadow);
    });
    expect(cast.filter(Boolean)).toHaveLength(on ? 5 : 0); // body, shell, two stalks, hat
  });
});
