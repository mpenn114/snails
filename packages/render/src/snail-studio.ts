/**
 * Snail studio (`?shot=1&studio=turntable|expressions|actions|hats|hats2|hatsback`): close-up sheets of the
 * mascot on a plain stage, lit like the game, for art review.
 */
import * as THREE from 'three';
import { SnailAssets } from './snail-assets.js';
import { SnailMesh } from './snail-mesh.js';
import type { SnailView } from './snail-view.js';
import { HAT_IDS } from './snail/hats/index.js';
import type { ExpressionKind } from './snail/snail-expression.js';
import { createGameView } from './view.js';

/** One snail on the sheet. */
interface Slot {
  /** Turn of the snail; 0 faces the camera. */
  yaw: number;
  view?: Partial<SnailView>;
  react?: ExpressionKind;
  /** Seconds of animation before capture. */
  time?: number;
  threat?: boolean;
  /** Changes the aim power every frame (charging). */
  charge?: boolean;
  labels?: boolean;
}

interface Sheet {
  columns: number;
  slots: Slot[];
}

const SIDE = -Math.PI / 2;
const THREE_Q = -0.45;

const SHEETS: Record<string, Sheet> = {
  turntable: {
    columns: 4,
    slots: [
      { yaw: 0 },
      { yaw: SIDE },
      { yaw: THREE_Q },
      { yaw: Math.PI },
      { yaw: THREE_Q, view: { colour: 0x1a46c8, teamIndex: 1 } },
      { yaw: SIDE, view: { colour: 0xffd21f, teamIndex: 2 } },
      { yaw: 0.75, view: { colour: 0x12d0e6, teamIndex: 5, health: 20 } },
      {
        yaw: Math.PI - 0.75,
        view: { colour: 0xb07cff, teamIndex: 3, isActive: true },
        labels: true,
      },
    ],
  },
  expressions: {
    columns: 4,
    slots: [
      { yaw: THREE_Q },
      { yaw: THREE_Q, react: 'hit', time: 0.2 },
      { yaw: THREE_Q, react: 'scare', time: 0.3 },
      { yaw: THREE_Q, react: 'cheer', time: 0.5 },
      { yaw: THREE_Q, react: 'sad', time: 1 },
      { yaw: THREE_Q, react: 'dizzy', time: 0.8 },
      { yaw: THREE_Q, view: { health: 12 }, time: 0.8 },
      {
        yaw: THREE_Q,
        view: { aiming: true, aimAngle: 0.5, isActive: true },
        charge: true,
        time: 0.9,
      },
    ],
  },
  actions: {
    columns: 4,
    slots: [
      { yaw: SIDE, react: 'fire', time: 0.07 },
      { yaw: SIDE, view: { grounded: false }, time: 0.4 },
      { yaw: THREE_Q, threat: true, time: 0.5 },
      { yaw: THREE_Q, view: { alive: false, health: 0 }, time: 0.3 },
      { yaw: SIDE, view: { aiming: true, aimAngle: 1.1 }, time: 0.8 },
      { yaw: THREE_Q, view: { health: 100, isActive: true }, labels: true, time: 1 },
      { yaw: THREE_Q, view: { health: 45, isActive: true }, labels: true, time: 0.6 },
      { yaw: SIDE, react: 'scare', time: 0.3 },
    ],
  },
  hats: {
    columns: 4,
    slots: HAT_IDS.slice(0, 8).map((hat) => ({ yaw: -0.35, view: { hat } })),
  },
  hats2: {
    columns: 4,
    slots: HAT_IDS.slice(8).map((hat) => ({ yaw: -0.35, view: { hat } })),
  },
  hatsback: {
    columns: 4,
    slots: HAT_IDS.slice(0, 8).map((hat) => ({ yaw: Math.PI - 0.5, view: { hat } })),
  },
};

const BASE: SnailView = {
  id: 'studio',
  teamId: 't',
  teamIndex: 0,
  colour: 0xe5283f,
  position: { x: 0, y: 0, z: 0 },
  facing: 0,
  health: 100,
  maxHealth: 100,
  alive: true,
  name: 'Gary',
  isActive: false,
  hat: 'flower',
};

const CELL_W = 2.9;
const CELL_H = 3;

function pose(mesh: SnailMesh, slot: Slot, i: number): void {
  const view: SnailView = {
    ...BASE,
    ...slot.view,
    position: { ...mesh.group.position },
    facing: slot.yaw - Math.PI / 2,
  };
  const frames = Math.round((slot.time ?? 0.1) * 60);
  if (!view.alive) {
    mesh.apply({ ...view, alive: true });
    mesh.animate(1 / 60, { ...view, alive: true });
  }
  mesh.calm = true;
  if (slot.threat) {
    const p = mesh.group.position;
    mesh.threats = [
      { position: { x: p.x + 1.4, y: p.y + 2.2, z: p.z + 2 }, velocity: { x: -4, y: -4, z: -5 } },
    ];
  }
  for (let f = 0; f < frames; f++) {
    const v = slot.charge ? { ...view, aimPower: (f % 60) / 60 } : view;
    mesh.apply(v);
    mesh.animate(1 / 60, v);
    if (f === 0 && slot.react) mesh.react(slot.react, 1);
  }
  mesh.barGroup.visible = slot.labels === true;
  mesh.nameTag.visible = slot.labels === true && i >= 0;
}

/** Backdrop, stands and posed snails of a sheet. */
function buildStage(sheet: Sheet, width: number, height: number): THREE.Group {
  const stage = new THREE.Group();
  const assets = new SnailAssets({ tier: 'high' });
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 3, height * 3),
    new THREE.MeshBasicMaterial({ color: 0x8cc7ec, toneMapped: false, fog: false }),
  );
  backdrop.position.set(0, 0, -6);
  stage.add(backdrop);
  sheet.slots.forEach((slot, i) => {
    const mesh = new SnailMesh(BASE.colour, assets, undefined, 11, 0);
    const col = i % sheet.columns;
    const row = Math.floor(i / sheet.columns);
    mesh.group.position.set(
      (col + 0.5) * CELL_W - width / 2,
      height / 2 - (row + 1) * CELL_H + 0.45,
      0,
    );
    pose(mesh, slot, i);
    mesh.setLabelScale(0.75);
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.12, 40),
      new THREE.MeshToonMaterial({ color: 0x86b04a }),
    );
    stand.position.copy(mesh.group.position).y -= 0.07;
    stage.add(stand, mesh.group);
  });
  return stage;
}

/** Builds and renders a sheet; resolves once a few frames are on screen. */
export async function runStudio(canvas: HTMLCanvasElement, name: string): Promise<void> {
  const sheet = SHEETS[name] ?? SHEETS.turntable!;
  const clock = { ms: 0 };
  let pending: ((t: number) => void) | null = null;
  const view = createGameView(canvas, {
    tier: 'high',
    waterLevel: -200,
    postProcessing: true,
    now: () => clock.ms,
    scheduler: {
      request: (cb) => ((pending = cb), 1),
      cancel: () => void (pending = null),
    },
  });
  view.resize(window.innerWidth, window.innerHeight);
  const rows = Math.ceil(sheet.slots.length / sheet.columns);
  const width = sheet.columns * CELL_W;
  const height = rows * CELL_H;
  view.roots.entities.add(buildStage(sheet, width, height));
  const camera = view.camera;
  camera.fov = 22;
  camera.updateProjectionMatrix();
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(height / 2 / tan, width / 2 / (tan * camera.aspect)) * 1.03;
  view.addUpdater(() => {
    camera.position.set(0, dist * 0.17, dist);
    camera.lookAt(0, 0, 0);
  });
  await view.postReady;
  for (let i = 0; i < 4; i++) {
    clock.ms += 16;
    const cb = pending as ((t: number) => void) | null;
    pending = null;
    cb?.(clock.ms);
    await new Promise((r) => setTimeout(r, 0));
  }
  Object.assign(window, { __shotReady: true });
}
