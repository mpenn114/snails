// Counts what made the match good or bad for a player.
export function createMetrics(isBot) {
  const m = {
    shots: { bot: 0, cpu: 0 },
    hits: { bot: 0, cpu: 0 },
    damage: { bot: 0, cpu: 0 },
    turnSeconds: [],
    botTurns: 0,
    stuckTurns: 0,
    stuckEvents: 0,
    noShotTurns: 0,
    inputs: {},
    dead: {},
    samples: 0,
    offScreen: 0,
    pageErrors: 0,
    /** Each bot shot: how far the target was, and the shot's record. */
    ranged: [],
    aimDistance: 0,
    blockedShots: 0,
  };
  let shot = null;
  m.event = (e, world) => {
    if (e.type === 'projectileFired' || e.type === 'meleeStruck') {
      const who = isBot(world.teamOf.get(e.snailId)) ? 'bot' : 'cpu';
      if (shot?.turn === world.turns) return;
      shot = { turn: world.turns, who, team: world.teamOf.get(e.snailId), hit: false };
      m.shots[who]++;
      if (who === 'bot') m.ranged.push({ distance: m.aimDistance, shot });
    } else if (e.type === 'snailDamaged' && shot && shot.turn === world.turns) {
      if (world.teamOf.get(e.snailId) === shot.team) return;
      m.damage[shot.who] += e.amount;
      if (!shot.hit) m.hits[shot.who]++;
      shot.hit = true;
    }
  };
  m.input = (kind, seen) => {
    m.inputs[kind] = (m.inputs[kind] ?? 0) + 1;
    if (!seen) m.dead[kind] = (m.dead[kind] ?? 0) + 1;
  };
  return m;
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
const sum = (o) => Object.values(o).reduce((n, v) => n + v, 0);

/** Hits out of shots per distance band (m). */
function byDistance(ranged) {
  const bands = [
    ['<10', 10],
    ['10-20', 20],
    ['20-30', 30],
    ['30+', Infinity],
  ];
  return Object.fromEntries(
    bands.map(([name, to], i) => {
      const inside = ranged.filter(
        (r) => r.distance < to && r.distance >= (bands[i - 1]?.[1] ?? 0),
      );
      return [name, `${inside.filter((r) => r.shot.hit).length}/${inside.length}`];
    }),
  );
}

/** Who won, from the bot's side. */
function winner(world) {
  if (!world.ended) return null;
  const team = world.ended.winnerTeamId;
  if (!team) return 'draw';
  const cpu = world.players.some((p) => p.cpu && p.teamIds?.includes(team));
  return cpu || team.startsWith('cpu') ? 'cpu' : 'bot';
}

/** One flat row per scenario. */
export function summarise(name, m, world, seconds) {
  const teams = world.match?.teams.length ?? 2;
  const left = new Map();
  for (const s of world.snap?.snails ?? []) {
    const team = world.teamOf.get(s.id);
    left.set(team, (left.get(team) ?? 0) + Math.max(0, s.health));
  }
  const times = m.turnSeconds;
  const rounds = Math.ceil(world.turns / teams);
  // Unfinished matches: project from how fast health has been going.
  const start =
    (world.match?.settings.startingHealth ?? 100) * (world.match?.teams[0]?.snails.length ?? 3);
  const worst = Math.max(0, ...[...left.values()].map((h) => start - h));
  return {
    scenario: name,
    finished: Boolean(world.ended),
    rounds,
    projectedRounds: world.ended ? rounds : worst ? Math.round((rounds * start) / worst) : null,
    healthLeft: [...left.values()].map(Math.round).join('/'),
    winner: winner(world),
    byDistance: byDistance(m.ranged),
    blockedShots: m.blockedShots,
    botShots: m.shots.bot,
    botHitRate: pct(m.hits.bot, m.shots.bot),
    botDamagePerShot: m.shots.bot ? Math.round(m.damage.bot / m.shots.bot) : 0,
    cpuHitRate: pct(m.hits.cpu, m.shots.cpu),
    secondsPerBotTurn: times.length ? Math.round(times.reduce((a, b) => a + b) / times.length) : 0,
    botTurns: m.botTurns,
    stuckTurns: m.stuckTurns,
    noShotTurns: m.noShotTurns,
    deadInputs: `${sum(m.dead)}/${sum(m.inputs)}`,
    deadByKind: m.dead,
    offScreen: pct(m.offScreen, m.samples),
    pageErrors: m.pageErrors,
    wallSeconds: Math.round(seconds),
  };
}
