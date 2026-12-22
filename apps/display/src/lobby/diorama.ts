import { createMatch, type MatchOptions } from '@snails/core';
import type { MatchSettings } from '@snails/protocol';
import { TEAM_COLORS, hexToCss, type MatchRenderer } from '@snails/render';
import { technologies, weapons } from '@snails/content-base';

/** Simulation steps run so the decorative snails settle on the ground. */
const SETTLE_STEPS = 150;
const STYLES = ['island', 'archipelago', 'highlands', 'canyon'] as const;
const NAMES = ['Gary', 'Turbo', 'Moss', 'Pebble', 'Nacho', 'Bramble', 'Dot', 'Waffle'];

/** What the diorama needs. */
export interface DioramaDeps {
  renderer: MatchRenderer;
  /** True when pans must be still (reduced motion). */
  still: boolean;
}

function options(seed: number, style: MatchSettings['mapStyle']): MatchOptions {
  const picked = style === 'random' ? STYLES[seed % STYLES.length]! : style;
  return {
    seed,
    teams: [0, 1, 2, 3].map((t) => ({
      id: `d${t}`,
      name: `Team ${t + 1}`,
      colour: hexToCss(TEAM_COLORS[t % TEAM_COLORS.length]!),
      snailNames: [NAMES[t * 2]!, NAMES[t * 2 + 1]!],
    })),
    terrain: { nx: 112, ny: 48, nz: 112, caveDensity: 0.1, style: picked },
    weapons: [...weapons],
    technologies: [...technologies],
  };
}

/** Builds the scene and points a slow orbiting camera at it; false if this seed cannot host it. */
function build(
  deps: DioramaDeps,
  seed: number,
  style: MatchSettings['mapStyle'],
  snailIds: Set<string>,
): boolean {
  let match: ReturnType<typeof createMatch>;
  try {
    match = createMatch(options(seed, style));
  } catch {
    return false;
  }
  for (let i = 0; i < SETTLE_STEPS; i++) match.sim.step(1 / 60);
  const { renderer } = deps;
  renderer.init({ grid: match.sim.terrain, waterLevel: match.sim.state.terrain.waterLevel });
  renderer.pushSnapshot(match.sim.snapshot());
  const snails = match.sim.state.teams.flatMap((t) => t.snails);
  for (const s of snails) snailIds.add(s.id);
  const mean = (k: 'x' | 'y' | 'z'): number =>
    snails.reduce((n, s) => n + s.position[k], 0) / snails.length;
  const size = match.sim.terrain.worldSize();
  const rig = renderer.cameraRig;
  rig?.setMode('cinematic');
  rig?.setShot({
    kind: 'orbit',
    center: { x: (mean('x') + size.x / 2) / 2, y: mean('y') - 1, z: (mean('z') + size.z / 2) / 2 },
    distance: Math.max(size.x, size.z) * 0.62,
    pitch: 0.34,
    rate: deps.still ? 0 : 0.035,
  });
  rig?.snap();
  return true;
}

/** The living garden behind the title screen. */
export interface Diorama {
  /** Shows a garden in `style`; rebuilds only when the style changes or after {@link stop}. */
  show(style: MatchSettings['mapStyle']): void;
  /** Forgets the scene (a match replaces it) and cancels a pending build. */
  stop(): void;
}

/**
 * Creates the title-screen diorama. Builds are deferred one tick so the menu paints first.
 * @param deps renderer and motion preference
 */
export function createDiorama(deps: DioramaDeps): Diorama {
  let shown: MatchSettings['mapStyle'] | null = null;
  let timer: number | null = null;
  let seed = 7 + Math.floor(Math.random() * 1000);
  const snailIds = new Set<string>();
  // Health bars and name tags belong to matches, not to a title-screen garden.
  deps.renderer.addLayer({
    name: 'diorama-quiet',
    updater: () => {
      for (const id of snailIds) {
        const mesh = deps.renderer.snailLayer?.get(id);
        if (mesh) mesh.barGroup.visible = mesh.nameTag.visible = false;
      }
    },
  });
  const stop = (): void => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    shown = null;
    snailIds.clear();
  };
  return {
    show(style) {
      if (shown === style) return;
      stop();
      shown = style;
      timer = window.setTimeout(() => {
        timer = null;
        for (let i = 0; i < 4 && !build(deps, seed, style, snailIds); i++) seed++;
      }, 30);
    },
    stop,
  };
}
