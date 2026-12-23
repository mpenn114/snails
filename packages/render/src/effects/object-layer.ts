import * as THREE from 'three';
import type { MapObject, MapObjectKind, SimEvent } from '@snails/core';
import type { FrameUpdater } from '../render-loop.js';
import { createToonMaterial } from '../style/materials.js';
import { CountdownLabels, type Countdown } from './countdown-label.js';
import { GadgetFx } from './gadget-fx.js';
import { OBJECT_MODELS } from './object-models.js';

/** Seconds the squash of a bounced mushroom lasts. */
const SQUASH_TIME = 0.45;
const LIT_BLINK = 18;
const IDLE_BLINK = 2.5;

interface View {
  kind: MapObjectKind;
  root: THREE.Group;
  body: THREE.Mesh;
  light: THREE.Mesh | null;
  squash: number;
}

/** Numbers over mines that are arming or have been tripped. */
function mineCountdowns(objects: readonly MapObject[]): Countdown[] {
  return objects.flatMap((o) => {
    const seconds = o.fuse ?? o.armSeconds;
    if (o.kind !== 'mine' || seconds === undefined || seconds <= 0) return [];
    return [{ id: o.id, position: o.position, value: Math.ceil(seconds) }];
  });
}

/**
 * Draws `GameState.objects`: pufferball barrels, bouncy mushrooms and seed pod mines. Lit
 * objects swell and shake; a mine's lamp is dull while arming, blinks slowly when armed and fast
 * once tripped. Pure view of the snapshot plus `mushroomBounced` events.
 */
export class ObjectLayer {
  /** Attach this to `roots.effects`. */
  readonly group = new THREE.Group();
  /** Loop-compatible updater: syncs from the render state each frame. */
  readonly updater: FrameUpdater;
  private readonly views = new Map<string, View>();
  private readonly geos = new Map<MapObjectKind, THREE.BufferGeometry>();
  private readonly bodyMat = createToonMaterial({
    color: 0xffffff,
    flat: true,
    vertexColors: true,
  });
  private readonly lampGeo = new THREE.IcosahedronGeometry(0.1, 1);
  private readonly lampOn = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  private readonly lampOff = new THREE.MeshBasicMaterial({ color: 0x6a3a30 });
  private readonly fx = new GadgetFx();
  private readonly labels = new CountdownLabels();
  private clock = 0;

  /** Creates an empty layer. */
  constructor() {
    this.group.name = 'objects';
    this.group.add(this.fx.group, this.labels.group);
    this.updater = (dt, state, ...rest) => {
      this.fx.updater(dt, state, ...rest);
      this.clock += dt;
      if (state) this.sync(state.snapshot.objects ?? [], dt);
    };
  }

  /** Number of live object views. */
  get size(): number {
    return this.views.size;
  }

  /** Plays gadget flourishes and starts the squash animation of bounced mushrooms. */
  handleEvents(events: readonly SimEvent[]): void {
    this.fx.handleEvents(events);
    for (const e of events) {
      if (e.type !== 'mushroomBounced') continue;
      const v = this.views.get(e.objectId);
      if (v) v.squash = SQUASH_TIME;
    }
  }

  private create(kind: MapObjectKind): View {
    let geo = this.geos.get(kind);
    if (!geo) {
      geo = OBJECT_MODELS[kind]();
      this.geos.set(kind, geo);
    }
    const root = new THREE.Group();
    const body = new THREE.Mesh(geo, this.bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    let light: THREE.Mesh | null = null;
    if (kind === 'mine') {
      light = new THREE.Mesh(this.lampGeo, this.lampOff);
      light.position.y = 0.26;
      root.add(light);
    }
    this.group.add(root);
    return { kind, root, body, light, squash: 0 };
  }

  private animate(v: View, o: MapObject, dt: number): void {
    const lit = o.fuse !== undefined;
    const throb = lit ? 1 + 0.12 * Math.abs(Math.sin(this.clock * LIT_BLINK)) : 1;
    v.squash = Math.max(0, v.squash - dt);
    const k = v.squash / SQUASH_TIME;
    const wobble = Math.sin(k * Math.PI * 4) * k * 0.3;
    v.body.scale.set(throb * (1 + wobble), throb * (1 - wobble), throb * (1 + wobble));
    v.root.position.set(o.position.x, o.position.y, o.position.z);
    v.root.rotation.z = lit ? Math.sin(this.clock * 40) * 0.06 : 0;
    if (!v.light) return;
    const rate = lit ? LIT_BLINK : IDLE_BLINK;
    const on = (o.armIn ?? 0) === 0 && Math.sin(this.clock * rate) > 0;
    v.light.material = on ? this.lampOn : this.lampOff;
  }

  /** Creates, animates and removes views to match `objects` by id. */
  sync(objects: readonly MapObject[], dt = 0): void {
    const seen = new Set<string>();
    for (const o of objects) {
      seen.add(o.id);
      let v = this.views.get(o.id);
      if (!v) {
        v = this.create(o.kind);
        this.views.set(o.id, v);
      }
      this.animate(v, o, dt);
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      v.root.removeFromParent();
      this.views.delete(id);
    }
    this.labels.sync(mineCountdowns(objects), this.clock);
  }

  /** Removes all views and frees shared geometry and materials. */
  dispose(): void {
    this.views.clear();
    this.fx.dispose();
    this.labels.dispose();
    for (const g of this.geos.values()) g.dispose();
    this.lampGeo.dispose();
    for (const m of [this.bodyMat, this.lampOn, this.lampOff]) m.dispose();
    this.group.removeFromParent();
  }
}
