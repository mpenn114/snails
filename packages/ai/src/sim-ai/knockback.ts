import {
  createInitialState,
  damageAround,
  movementSystem,
  RngStreams,
  SdfGrid,
  Simulation,
  type ContentRegistries,
  type DamageSpec,
} from '@snails/core';

const CELL = 0.5;
const [NX, NY, NZ] = [200, 48, 40];
const GROUND = 8;
/** How far (m) to the side of the victim a good hit lands. */
const OFFSET = 0.6;

/** Metres a snail on endless flat ground ends up from where a good hit of `spec` caught it. */
export function knockbackTravel(spec: DamageSpec): number {
  const grid = new SdfGrid(NX, NY, NZ, CELL);
  for (let z = 0; z < NZ; z++)
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) grid.data[grid.index(x, y, z)] = y * CELL - GROUND;
  const start = { x: 8, y: GROUND + 0.4, z: 10 };
  const state = createInitialState({
    seed: 1,
    teams: [
      { id: 'a', name: 'A', colour: '#f00', snails: [{ id: 'v', name: 'V', position: start }] },
    ],
    terrain: { nx: NX, ny: NY, nz: NZ },
  });
  const sim = new Simulation({ state, terrain: grid, rng: new RngStreams(1) });
  let hit = false;
  sim.addSystem('blast', (ctx) => {
    if (hit) return;
    hit = true;
    const centre = { x: start.x - OFFSET, y: start.y, z: start.z };
    damageAround(ctx, centre, spec, { weaponId: 'test', ownerSnailId: 'nobody' });
  });
  sim.addSystem('movement', movementSystem());
  for (let i = 0; i < 600; i++) sim.step();
  return state.teams[0]!.snails[0]!.position.x - start.x;
}

/** One line per weapon that shoves: metres travelled on flat ground after a good hit. */
export function formatKnockback(registries: ContentRegistries): string {
  const rows = registries.weapons.list().flatMap((w) => {
    const specs = JSON.stringify(w.effects);
    const found: DamageSpec[] = [];
    JSON.parse(specs, (_key, value: unknown) => {
      const effect = value as Partial<DamageSpec> | null;
      if (effect && typeof effect === 'object' && (effect.knockback ?? 0) > 0) {
        found.push({ maxDamage: 0, radius: 3, falloff: 'linear', ...effect } as DamageSpec);
      }
      return value;
    });
    if (found.length === 0) return [];
    const travel = Math.max(...found.map(knockbackTravel));
    return [`  ${w.id.replace('base:', '').padEnd(18)} ${travel.toFixed(1)} m`];
  });
  return ['travel on flat ground after a good hit', ...rows].join('\n');
}
