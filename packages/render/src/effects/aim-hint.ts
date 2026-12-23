import * as THREE from 'three';
import { MotionSchema, predictTrajectory, sightOrigin, type WeaponLaunchSpec } from '@snails/core';
import type { ExtraLayer } from '../match-renderer.js';
import { PALETTE } from '../style/palette.js';
import { resolveTeamColour } from '../snail-view.js';
import { createChevronGeometry, createDotMaterial, createMarkerMaterial } from './aim-materials.js';
import { dotRadius, layoutDots, type DotLayout, type DotPoint } from './aim-dots.js';

/** Live aim relayed by the server for the active snail. */
export interface AimHintInput {
  snailId: string;
  /** Launch parameters of the snail's selected weapon, as relayed by the server. */
  launch?: WeaponLaunchSpec;
  /**
   * Motion parameters of the selected weapon (a drill previews as a short straight line);
   * unparseable or omitted means a plain ballistic arc.
   */
  motion?: { kind: string };
  /** Melee weapons show a strike marker this far ahead instead of an arc. */
  melee?: { reach: number };
  /** Pitch in radians. */
  angle: number;
  /** Power 0..1. */
  power: number;
  /** Local yaw overriding the snapshot's (radians), so turning shows at once. */
  facing?: number;
  /** Draw only this far along the path (metres), fading out, with no landing marker. */
  maxLength?: number;
  /** A player's aim: the shot leaves from the snail's eyes. */
  fromEyes?: boolean;
}

/** Tuning of the hint trajectory. */
export interface AimHintOptions {
  /** Number of trajectory samples (default 28). */
  samples?: number;
  /** Simulation steps (core's fixed timestep) between samples (default 5, ~0.083 s). */
  stepsPerSample?: number;
  /** Metres between dots (default 0.8). */
  dotSpacing?: number;
  /**
   * Whether a world point is inside terrain. When given, the arc stops at the first solid point
   * and a landing ring marks it; without it the whole arc shows and there is no ring.
   */
  isSolid?: (p: DotPoint) => boolean;
  /**
   * Draw the dots on top of terrain and snails instead of depth-testing them (default false).
   * Used by the phone's behind-the-snail aim view, where the arc would otherwise vanish behind
   * the shell and the slope in front of the camera.
   */
  seeThrough?: boolean;
  /** Metres of the path next to the snail left undrawn (default 0.9). */
  skip?: number;
  /** Size of the dots (default 1). */
  dotScale?: number;
}

/** A point in metres. */
export interface HintPoint {
  x: number;
  y: number;
  z: number;
}

/** Controller of the aim hint layer. */
export interface AimHint {
  /** Layer to pass to `MatchRenderer.addLayer`. */
  layer: ExtraLayer;
  /** Sets the aim to show, or null to hide it. */
  set(aim: AimHintInput | null): void;
  /** Releases GPU resources. */
  dispose(): void;
}

/** Most dots drawn. */
const MAX_DOTS = 96;
/** Dots this close to the snail are skipped. */
const SKIP = 0.9;
/** How fast the dots march along the arc, m/s. */
const MARCH_SPEED = 1.4;

const ACCENT = new THREE.Color(PALETTE.uiAccent);
const PAPER = new THREE.Color(PALETTE.uiPaper);
const tmpMat = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpColor = new THREE.Color();

/** Resources of the dotted arc and landing marker. */
interface Parts {
  group: THREE.Group;
  dots: THREE.InstancedMesh;
  marker: THREE.Mesh;
  chevron: THREE.Group;
  chevronFill: THREE.MeshBasicMaterial;
  disposables: { dispose(): void }[];
}

/** The bobbing arrow over the landing point, inked for contrast, always facing the camera. */
function buildChevron(): Pick<Parts, 'chevron' | 'chevronFill' | 'disposables'> {
  const geo = createChevronGeometry();
  const flat = (color: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true });
  const ink = flat(PALETTE.uiInk);
  const fill = flat(0xffffff);
  const back = new THREE.Mesh(geo, ink);
  back.scale.set(1.3, 1.34, 1);
  back.position.y = -0.11;
  const front = new THREE.Mesh(geo, fill);
  back.renderOrder = 14;
  front.renderOrder = 15;
  const chevron = new THREE.Group();
  chevron.add(back, front);
  front.onBeforeRender = (_r, _s, camera) => {
    chevron.quaternion.copy(camera.quaternion);
  };
  return { chevron, chevronFill: fill, disposables: [geo, ink, fill] };
}

function buildParts(seeThrough: boolean): Parts {
  const dotGeo = new THREE.PlaneGeometry(1, 1);
  const markGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const dotMat = createDotMaterial(PALETTE.uiInk, seeThrough);
  const markMat = createMarkerMaterial(PALETTE.uiPaper);
  const dots = new THREE.InstancedMesh(dotGeo, dotMat, MAX_DOTS);
  dots.frustumCulled = false;
  dots.renderOrder = 11;
  dots.setColorAt(0, tmpColor.set(0xffffff));
  const marker = new THREE.Mesh(markGeo, markMat);
  marker.renderOrder = 12;
  const { chevron, chevronFill, disposables } = buildChevron();
  marker.visible = false;
  chevron.visible = false;
  const group = new THREE.Group();
  group.name = 'aim-hint';
  group.visible = false;
  group.add(dots, marker, chevron);
  return {
    group,
    dots,
    marker,
    chevron,
    chevronFill,
    disposables: [dotGeo, markGeo, dotMat, markMat, ...disposables],
  };
}

/** Writes the dots; a bright swell runs along the arc from the snail towards the target. */
function writeDots(
  parts: Parts,
  layout: DotLayout,
  buf: Float32Array,
  time: number,
  { fade, scale }: { fade: boolean; scale: number },
): void {
  const { dots } = parts;
  for (let i = 0; i < MAX_DOTS; i++) {
    const live = i < layout.count;
    const k = i * 4;
    const u = live ? (buf[k + 3] ?? 0) : 0;
    const swell = Math.max(0, Math.sin((u * 2.2 - time * 1.4) * Math.PI * 2)) ** 6;
    // A path cut short thins away towards its end.
    const r = live ? dotRadius(u) * (1 + 0.35 * swell) * (fade ? 1 - 0.85 * u : 1) * scale : 0;
    tmpPos.set(buf[k] ?? 0, buf[k + 1] ?? 0, buf[k + 2] ?? 0);
    tmpScale.set(r, r, r);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    dots.setMatrixAt(i, tmpMat);
    dots.setColorAt(i, tmpColor.lerpColors(ACCENT, PAPER, Math.min(1, u * 1.3 + swell)));
  }
  dots.instanceMatrix.needsUpdate = true;
  if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
}

/** A path cut short thins away towards its end. */
const dotStyle = (
  aim: AimHintInput | null,
  o: AimHintOptions,
): { fade: boolean; scale: number } => ({
  fade: aim?.maxLength !== undefined,
  scale: o.dotScale ?? 1,
});

/**
 * Creates the aim hint: a marching arc of tapering dots (accent to paper, ink rim) along the
 * predicted path of the active snail's shot, ending in a team-coloured target and arrow where it
 * meets terrain.
 */
export function createAimHint(opts: AimHintOptions = {}): AimHint {
  const samples = opts.samples ?? 28;
  const spacing = opts.dotSpacing ?? 0.8;
  const parts = buildParts(opts.seeThrough ?? false);
  const buf = new Float32Array(MAX_DOTS * 4);
  let aim: AimHintInput | null = null;
  let time = 0;
  const show = (layout: DotLayout, colour: number): void => {
    writeDots(parts, layout, buf, time, dotStyle(aim, opts));
    placeMarker(parts, layout, colour, time);
  };
  const layer: ExtraLayer = {
    name: 'aim-hint',
    group: parts.group,
    updater: (dt, state) => {
      time += dt;
      const team = aim
        ? state?.snapshot.teams.find((t) => t.snails.some((s) => s.id === aim?.snailId))
        : undefined;
      const snail = team?.snails.find((s) => s.id === aim?.snailId);
      const launch = aim?.launch;
      if (!aim || !state || !team || !snail || !snail.alive || !launch) {
        parts.group.visible = false;
        return;
      }
      const colour = resolveTeamColour(team.colour, state.snapshot.teams.indexOf(team));
      if (aim.melee) {
        show(strikeLayout(aimed(snail, aim), aim.melee.reach), colour);
        parts.group.visible = true;
        return;
      }
      const pts = predictTrajectory(
        aim.fromEyes ? sightOrigin(snail.position, { launch }) : snail.position,
        aimed(snail, aim).facing,
        aim,
        launch,
        state.snapshot.wind,
        samples,
        opts.stepsPerSample,
        MotionSchema.safeParse(aim.motion).data,
      );
      const phase = (time * MARCH_SPEED) % spacing;
      const layout = arcLayout(pts, aim.maxLength, spacing, phase, buf, opts);
      show(layout, colour);
      parts.group.visible = layout.count > 0;
    },
  };
  return {
    layer,
    set: (a) => {
      aim = a;
      if (!a) parts.group.visible = false;
    },
    dispose: () => {
      for (const d of parts.disposables) d.dispose();
      parts.dots.dispose();
      parts.group.removeFromParent();
    },
  };
}

/** The snail's place and yaw, the latter as aimed locally when the player is turning it. */
function aimed(
  snail: { position: DotPoint; facing: number },
  aim: AimHintInput,
): { position: DotPoint; facing: number } {
  return { position: snail.position, facing: aim.facing ?? snail.facing };
}

/** The first `max` metres of a path. */
function firstMetres(pts: readonly DotPoint[], max: number): DotPoint[] {
  const out: DotPoint[] = pts.slice(0, 1);
  let length = 0;
  for (let i = 1; i < pts.length && length < max; i++) {
    const a = pts[i - 1] as DotPoint;
    const b = pts[i] as DotPoint;
    const step = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const t = Math.min(1, (max - length) / Math.max(1e-6, step));
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    length += step;
  }
  return out;
}

/** Dots along the path; one cut short has no landing marker. */
function arcLayout(
  pts: readonly DotPoint[],
  maxLength: number | undefined,
  spacing: number,
  phase: number,
  buf: Float32Array,
  { isSolid, skip = SKIP }: AimHintOptions,
): DotLayout {
  const shown = maxLength === undefined ? pts : firstMetres(pts, maxLength);
  const layout = layoutDots(shown, spacing, phase, skip, MAX_DOTS, buf, isSolid);
  if (maxLength !== undefined) layout.impact = null;
  return layout;
}

/** Marker-only layout for a melee strike `reach` metres ahead of the snail (no dots). */
function strikeLayout(snail: { position: DotPoint; facing: number }, reach: number): DotLayout {
  const impact = {
    x: snail.position.x + Math.cos(snail.facing) * reach,
    y: snail.position.y - 0.3,
    z: snail.position.z - Math.sin(snail.facing) * reach,
  };
  return { count: 0, impact, length: 0 };
}

function placeMarker(parts: Parts, layout: DotLayout, colour: number, time: number): void {
  const at = layout.impact;
  parts.marker.visible = !!at;
  parts.chevron.visible = !!at;
  if (!at) return;
  const size = 1.15 * (0.95 + 0.05 * Math.sin(time * 5));
  parts.marker.position.set(at.x, at.y + 0.12, at.z);
  parts.marker.scale.set(size, 1, size);
  parts.chevron.position.set(at.x, at.y + 1 + 0.18 * Math.sin(time * 4.5), at.z);
  parts.chevron.scale.setScalar(0.8);
  const mat = parts.marker.material as THREE.ShaderMaterial;
  (mat.uniforms.uColour?.value as THREE.Color).setHex(colour);
  (mat.uniforms.uTime as THREE.IUniform<number>).value = time;
  parts.chevronFill.color.setHex(colour);
}
