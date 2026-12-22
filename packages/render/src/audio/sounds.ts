/** The sound registry: how each cue is built and how the mixer should treat it. */
import type { Kit } from './kit.js';
import type { BusName } from './mixer.js';
import { blastScale, type CueId, type CueRequest } from './recipes.js';
import * as jingle from './sfx-jingles.js';
import * as hit from './sfx-impacts.js';
import { launch } from './sfx-weapons.js';
import * as world from './sfx-world.js';
import * as gadget from './sfx-gadgets.js';
import { speak } from './voices.js';

/** How a cue is rendered. */
export interface SoundDesign {
  build(k: Kit, req: CueRequest): void;
  bus?: BusName;
  /** Higher survives voice stealing (0..9). */
  priority?: number;
  /** Reverb send amount. */
  verb?: number;
  /** Minimum seconds between two plays. */
  cooldown?: number;
}

const SOUNDS: Readonly<Record<CueId, SoundDesign>> = {
  fire: { build: (k, r) => launch(k, r.weaponId), priority: 6, verb: 0.15 },
  explosion: {
    build: (k, r) => hit.explosion(k, r.weaponId, r.radius),
    priority: 8,
    verb: 0.35,
  },
  splash: { build: (k) => hit.splash(k), priority: 6, verb: 0.25 },
  hurt: {
    build: (k, r) => hit.shellKnock(k, r.material, Math.min(1.2, 0.5 + (r.amount ?? 20) / 80)),
    priority: 5,
    verb: 0.1,
  },
  crack: { build: (k) => hit.crack(k), priority: 4, verb: 0.1 },
  death: {
    build: (k) => {
      hit.crack(k);
      hit.goo(k, 0.7);
    },
    priority: 7,
    verb: 0.3,
  },
  shellTap: { build: (k, r) => hit.shellKnock(k, r.material), priority: 4, verb: 0.12 },
  crystalChime: {
    build: (k) => {
      hit.shellKnock(k, 'crystal');
      jingle.hillScored(k);
    },
    priority: 4,
    verb: 0.4,
  },
  bonk: { build: (k) => hit.bonk(k), priority: 6, verb: 0.2 },
  goo: { build: (k) => hit.goo(k), priority: 5, verb: 0.1, cooldown: 0.1 },
  sporePuff: { build: (k) => hit.sporePuff(k), priority: 5, verb: 0.3, cooldown: 0.3 },
  ropeTwang: { build: (k) => world.ropeTwang(k), priority: 4, verb: 0.15 },
  jump: { build: (k) => world.jump(k, false), priority: 3, cooldown: 0.08 },
  airJump: { build: (k) => world.jump(k, true), priority: 3, cooldown: 0.08 },
  land: { build: (k, r) => world.land(k, r.impact), priority: 3, cooldown: 0.09 },
  squelch: { build: (k) => world.squelch(k), priority: 1, cooldown: 0.26 },
  crateSpawn: { build: (k) => world.crateSpawn(k), priority: 5, verb: 0.3 },
  crateLand: { build: (k) => world.crateLand(k), priority: 4, verb: 0.15 },
  crateBreak: { build: (k) => world.crateBreak(k), priority: 4, verb: 0.2 },
  cratePickup: {
    build: (k) => {
      world.crateLand(k);
      jingle.hillScored(k);
    },
    priority: 5,
    verb: 0.2,
  },
  heal: { build: (k) => world.heal(k), priority: 5, verb: 0.35 },
  incoming: { build: (k) => world.incoming(k), priority: 6, verb: 0.2, cooldown: 0.5 },
  siren: { build: (k) => world.siren(k), priority: 9, verb: 0.3, cooldown: 3 },
  waterRise: { build: (k) => world.waterRise(k), priority: 6, verb: 0.2, cooldown: 1 },
  heartbeat: { build: (k) => world.heartbeat(k), priority: 2 },
  timerWarning: { build: (k, r) => jingle.timerWarning(k, r.seconds), priority: 7 },
  turnStart: { build: (k) => jingle.turnStart(k), priority: 8, verb: 0.3 },
  weaponSelect: { build: (k) => jingle.weaponSelect(k), priority: 3, cooldown: 0.06 },
  uiClick: { build: (k) => jingle.uiClick(k), priority: 3, cooldown: 0.04 },
  researchStart: { build: (k) => jingle.researchStart(k), priority: 4, verb: 0.3 },
  researchComplete: { build: (k) => jingle.researchComplete(k), priority: 8, verb: 0.4 },
  hillScored: { build: (k) => jingle.hillScored(k), priority: 5, verb: 0.3 },
  victory: { build: (k) => jingle.victory(k), priority: 9, verb: 0.3, cooldown: 2 },
  defeat: { build: (k) => jingle.defeat(k), priority: 9, verb: 0.3, cooldown: 2 },
  sneeze: { build: (k) => gadget.sneeze(k), priority: 7, verb: 0.2 },
  wallGrow: { build: (k) => gadget.wallGrow(k), priority: 6, verb: 0.2 },
  whirl: { build: (k) => gadget.whirl(k), priority: 6, verb: 0.25 },
  acidCloud: { build: (k) => gadget.acidCloud(k), priority: 5, verb: 0.2, cooldown: 0.3 },
  saltGlow: { build: (k) => gadget.saltGlow(k), priority: 5, verb: 0.4, cooldown: 0.4 },
  mineArm: { build: (k) => gadget.mineArm(k), priority: 5, verb: 0.15 },
  mineBeep: { build: (k) => gadget.mineBeep(k), priority: 8, verb: 0.1 },
  barrelHiss: { build: (k) => gadget.barrelHiss(k), priority: 7, verb: 0.15, cooldown: 0.15 },
  barrelBurst: { build: (k) => gadget.barrelBurst(k), priority: 7, verb: 0.3 },
  boing: { build: (k) => gadget.boing(k), priority: 5, verb: 0.15, cooldown: 0.1 },
  swap: { build: (k) => gadget.swap(k), priority: 6, verb: 0.35, cooldown: 0.3 },
  eggStick: { build: (k) => gadget.eggStick(k), priority: 7, verb: 0.15 },
  backflip: { build: (k) => gadget.backflip(k), priority: 4, verb: 0.15, cooldown: 0.1 },
  retreat: { build: (k) => gadget.retreat(k), priority: 4, verb: 0.15, cooldown: 0.2 },
  hatch: { build: (k) => gadget.hatch(k), priority: 6, verb: 0.3 },
  voice: {
    build: (k, r) => speak(k, r.mood ?? 'select', r.snailId),
    bus: 'voice',
    priority: 6,
    verb: 0.12,
  },
};

/**
 * The design of a cue.
 * @param id cue id
 */
export function soundFor(id: CueId): Required<SoundDesign> {
  return { bus: 'sfx', priority: 3, verb: 0, cooldown: 0, ...SOUNDS[id] };
}

/**
 * How hard a cue should duck the music: amount 0..1 and recovery seconds, or undefined.
 * @param req the cue
 */
export function duckFor(req: CueRequest): { amount: number; release: number } | undefined {
  if (req.id === 'explosion') {
    const { gain, size } = blastScale(req.radius);
    return { amount: 0.25 + 0.5 * gain, release: 0.6 + 0.6 * size };
  }
  if (req.id === 'victory' || req.id === 'defeat') return { amount: 0.8, release: 3 };
  if (req.id === 'siren') return { amount: 0.6, release: 2.5 };
  if (req.id === 'researchComplete' || req.id === 'turnStart') return { amount: 0.35, release: 1 };
  return undefined;
}
