/**
 * Camera review reel (`?demo=reel`): a scripted bot match on a manual clock, so sequences of
 * frames can be captured deterministically. `window.__reel.step(n)` advances n frames of 50 ms.
 */
import {
  FIXED_DT,
  chooseAim,
  createMatch,
  createScriptedBot,
  pickTarget,
  type Simulation,
} from '@snails/core';
import { MatchRenderer, createGameView } from '@snails/render';
import { aimWithCamera } from '../match/camera-controls';
import { hudFromSnapshot } from '../match/hud-model';
import { createBroadcast } from '../hud/broadcast';
import { mountReplayTag } from '../hud/replay-tag';
import { TERRAIN_TEXTURES } from '../terrain-textures';
import { HARNESS_WEAPON, harnessMatchOptions } from './fake-server';

const TICKS_PER_FRAME = 3;
/** Ticks into a turn at which the bot starts to show its aim, and then fires. */
const AIM_AT = 270;
const FIRE_AT = 370;

interface ReelWindow {
  __reel?: { step: (frames: number) => Promise<unknown> };
}

function setup(canvas: HTMLCanvasElement, root: HTMLElement, params: URLSearchParams) {
  const clock = { ms: 0 };
  let pending: ((t: number) => void) | null = null;
  const tag = mountReplayTag(root);
  let replay: string | null = null;
  const renderer = new MatchRenderer({
    now: () => clock.ms,
    modelBaseUrl: `${import.meta.env.BASE_URL}models/`,
    terrainTextures: { ...TERRAIN_TEXTURES, anisotropy: 1 },
    rigOptions: { shakeScale: params.get('reducedMotion') === '1' ? 0 : 1 },
    cinema: { broadcast: true, onReplay: (r) => ((replay = r), tag.show(r)) },
    makeView: ({ bounds, waterLevel }) =>
      createGameView(canvas, {
        tier: params.get('tier') === 'medium' ? 'medium' : 'low',
        terrainBounds: bounds,
        waterLevel,
        now: () => clock.ms,
        scheduler: {
          request: (cb) => ((pending = cb), 1),
          cancel: () => void (pending = null),
        },
      }),
  });
  renderer.resize(window.innerWidth, window.innerHeight);
  const frame = async (ms: number): Promise<void> => {
    clock.ms += ms;
    const cb = pending;
    pending = null;
    cb?.(clock.ms);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { renderer, frame, replaying: () => replay };
}

/** Takes the active bot's turn: shows the aim for a moment, then fires. */
function director(sim: Simulation, teams: readonly string[]) {
  const bots = teams.map((id) => createScriptedBot(id, HARNESS_WEAPON));
  let turn = -1;
  let ticks = 0;
  return (showAim: (aim: { snailId: string; angle: number; power: number } | null) => void) => {
    const t = sim.state.turn;
    if (t.turnNumber !== turn) [turn, ticks] = [t.turnNumber, 0];
    ticks++;
    const snail = sim.state.teams
      .flatMap((x) => x.snails)
      .find((s) => s.id === t.activeSnailId && s.alive);
    if (t.phase === 'action' && !t.fired && snail) {
      const target = pickTarget(sim, snail);
      if (ticks === AIM_AT && target) {
        const facing = Math.atan2(
          -(target.position.z - snail.position.z),
          target.position.x - snail.position.x,
        );
        const aim = chooseAim(
          { ...snail, facing },
          target.position,
          HARNESS_WEAPON,
          sim.state.wind,
        );
        sim.submit({ type: 'aim', snailId: snail.id, facing, ...aim }, snail.teamId);
        showAim({ snailId: snail.id, ...aim });
      }
      if (ticks < FIRE_AT) return;
      showAim(null);
    }
    for (const bot of bots) bot(sim);
  };
}

/** Mounts the broadcast HUD for the reel's match. */
function startHud(renderer: MatchRenderer, root: HTMLElement, sim: Simulation) {
  const broadcast = createBroadcast(renderer, root);
  const teams = sim.state.teams;
  broadcast.start({
    suddenDeathRound: null,
    roster: {
      teams: teams.map((t) => ({ id: t.id, name: t.name, colour: t.colour })),
      snails: teams.flatMap((t) => t.snails.map((s) => ({ id: s.id, name: s.name, teamId: t.id }))),
    },
  });
  broadcast.setVisible(true);
  return broadcast;
}

/** Runs the reel on the page. */
export async function runReel(root: HTMLElement, params: URLSearchParams): Promise<void> {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const seed = Number(params.get('seed') ?? 7);
  const options = harnessMatchOptions({ seed, teams: 2, snailsPerTeam: 2 });
  const sim = createMatch(options).sim;
  const { renderer, frame, replaying } = setup(canvas, root, params);
  renderer.init({ grid: sim.terrain, waterLevel: sim.state.terrain.waterLevel });
  const broadcast = startHud(renderer, root, sim);
  const teams = sim.state.teams;
  const hp = Number(params.get('hp') ?? 40);
  for (const s of teams.flatMap((t) => t.snails)) s.health = hp;
  const aim = aimWithCamera({ set: () => undefined }, renderer, () => sim.snapshot());
  const play = director(
    sim,
    options.teams.map((t) => t.id),
  );
  renderer.pushSnapshot(sim.snapshot());
  for (let i = 0; i < 4000 && !renderer.terrainMeshes?.idle; i++) {
    await frame(0);
    if (i % 20 === 0) console.log(`reel meshing ${i}`);
    await new Promise((r) => setTimeout(r, 30));
  }

  const tick = (): void => {
    play((a) => aim.set(a ? { ...a, launch: HARNESS_WEAPON.launch } : null));
    const events = sim.step(FIXED_DT);
    if (events.length) {
      renderer.handleEvents(events);
      broadcast.events(events);
    }
  };
  let count = 0;
  const step = async (frames: number): Promise<unknown> => {
    for (let f = 0; f < frames; f++) {
      for (let i = 0; i < TICKS_PER_FRAME; i++) {
        if (sim.state.match.status === 'playing') tick();
      }
      const s = sim.snapshot();
      s.tick = Math.max(s.tick, count);
      broadcast.snapshot(s);
      broadcast.update(hudFromSnapshot(s, null, winnerOf(sim), null));
      renderer.pushSnapshot(s);
      count = s.tick + 1;
      await frame(50);
    }
    const director_ = renderer.cameraRig?.director;
    return {
      shot: director_?.kind,
      replay: replaying(),
      tick: sim.state.tick,
      turn: sim.state.turn.turnNumber,
      projectiles: sim.state.projectiles.length,
      status: sim.state.match.status,
    };
  };
  (window as unknown as ReelWindow).__reel = { step };
}

function winnerOf(sim: Simulation) {
  const m = sim.state.match;
  if (m.status === 'playing') return null;
  const team = sim.state.teams.find((t) => t.id === m.winnerTeamId);
  return team ? { name: team.name, colour: team.colour } : { name: null, colour: null };
}
