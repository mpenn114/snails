# Solo trials

Single-player challenges: one snail, a hand-made arena, a fixed loadout and an objective. 24
trials in 4 chapters plus a daily challenge. This page is the contract for the server and UI; the
rules live in `packages/core/src/trials`, the data in `packages/content-base/src/trials`.

## Data

`trials` and `trialChapters` come from `@snails/content-base`. A `TrialDefinition`
(`TrialSchema` in core) holds `id`, `chapter`, `title`, `brief`, `hint`, `seed`, `arena`
(surface profile along x, width), `player`, `targets` (spot and health), `objects` (barrels,
mushrooms), `loadout` (uses per weapon; unlisted weapons have none), `wind`, `objective`, `par`
and `maxTurns`.

| Objective | Cleared when |
|---|---|
| `destroy` | every target is dead |
| `drown` | every target is dead, all of them by drowning |
| `oneShot` | every target dies from the first shot (a second is not allowed) |
| `reach` | your snail rests within `radius` of the spot |
| `survive` | your snail outlives `turns` of your turns while the water rises |

Stars come from `par.metric`: for `shots` and `turns` use at most `three` (else at most `two`,
else one star); for `health` finish with at least `three` (or `two`) health.

## Running a trial

```ts
const match = createTrialMatch(def, registries); // player team 'you' (snail 'you:0'), team 'targets'
let progress = initialTrialProgress();

// every fixed step
const auto = trialAutoCommand(match.sim.state); // targets never act: end their turns
if (auto) match.sim.enqueue(auto);
progress = trackTrial(progress, match.sim.step());
const result = evaluateTrial(def, match.sim.state, progress); // {status, stars}
```

Player input is the ordinary command set, submitted with issuer `'you'`. Stop the trial when
`status` leaves `playing`; the match status may still say `playing`. All of this is pure and
deterministic, so a trial can be replayed or verified by the server from the command log.

**Terrain replica.** The arena is not generated from the seed. A client must build it with
`generateArenaTerrain(def.arena)` (same grid as the server; water level `TRIAL_WATER`) and then
apply terrain events as usual. The match settings the server announces do not describe it, so the
wire messages need the trial id (or the arena).

`runTrialSolution(def, registries, actions)` plays a script (`fire`, `move`, `end`) and returns
the final state and result; the per-chapter tests replay one three-star script per trial.
Changing weapon or physics numbers can break a script: that is the point, so re-find it rather
than loosening the par.

## Daily challenge

`dailyTrial('YYYY-MM-DD', registries)` returns `{ trial, solution }`. The date picks one of four
kinds: `destroy` (hit a target), `oneShot` (hit two at once), `drown` (crawl up and sneeze a
snail into the sea) or `reach` (crawl and hop to a ledge). The arena comes from the date too, the
trial is built around a known solution and verified by playing it, so every day is clearable with
three stars. It costs a few simulations (tens of
milliseconds). The server should call it with its own UTC date; the same content version gives
the same challenge, so store the content version alongside leaderboard scores.

## On the wire and on the TV

The TV's local player (the room host) sends `startTrial {trialId}` (`daily` or `daily-<today>` for
the daily). `matchStarted` then carries `trial {id, arena}`, and `trialState` reports status, stars,
shots, turns, targets and health whenever they change. A running trial never times out to the lobby:
the host restarts it (`rematch` or `startTrial`), moves on, or sends `toLobby`. Progress (stars and
best score per trial id) is kept in the browser's localStorage.
