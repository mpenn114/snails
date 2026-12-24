import { decodeSnapshot, type ServerMessage, type WireTeamEntry } from '@snails/protocol';
import { technologies, weapons } from '@snails/content-base';
import {
  suggestResearch,
  type GameState,
  type Team,
  type TechnologyDefinition,
} from '@snails/core';
import { defaultWeaponId, stockFor, weaponBlock, type InventoryView } from '@snails/protocol';
import type { Action } from './bindings';
import { safeStorage } from '../hud/preferences';
import { RESEARCH_TIP, createCoach, deedOf } from './coach';
import { bindInput } from './input';
import { createTurnControls } from './turn-controls';
import { createSoloAim, type SoloAim } from './solo-aim';
import type { MatchRenderer } from '@snails/render';
import { createOverlays, type Overlays } from './overlays';
import { hudMarkup, windowStart, type HudState } from './hud-view';
import type { SoloSession } from './session';

const TICK_MS = 50;
const PASS_MS = 2600;

type Start = Extract<ServerMessage, { type: 'matchStarted' }>;

interface State {
  match: Start;
  turn: { teamId: string; playerId: string | undefined } | null;
  phase: string;
  seconds: number | null;
  selected: string | null;
  inventory: Map<string, InventoryView>;
  research: Map<string, WireTeamEntry>;
  /** Power of each team's last shot, marked on the meter. */
  lastPower: Map<string, number>;
  winner: string | null | undefined;
  passUntil: number;
}

const fresh = (match: Start): State => ({
  match,
  turn: null,
  phase: 'intro',
  seconds: null,
  selected: null,
  inventory: new Map(),
  research: new Map(),
  lastPower: new Map(),
  winner: undefined,
  passUntil: 0,
});

/** The person at the computer whose turn it is, if any. */
function commander(s: State, session: SoloSession) {
  return session.players.find((p) => p.id === s.turn?.playerId);
}

function usable(s: State) {
  const inv = s.turn ? (s.inventory.get(s.turn.teamId) ?? null) : null;
  return weapons
    .filter((w) => weaponBlock(w, inv) === null)
    .map((weapon) => ({ weapon, stock: stockFor(weapon, inv) }));
}

/** Three suggestions for the team about to play, if it has nothing on the go. */
function researchPicks(s: State, team: string | undefined): TechnologyDefinition[] {
  const entry = s.research.get(team ?? '');
  const setting = s.match.settings.research;
  if (setting === 'off' || !entry?.research) return [];
  const byId = new Map(technologies.map((t) => [t.id, t]));
  return suggestResearch(
    { research: setting } as GameState,
    { researched: entry.researched ?? [], research: entry.research } as unknown as Team,
    technologies,
    { get: (id) => byId.get(id) },
  );
}

function statusLine(s: State, mine: boolean): string {
  const team = s.match.teams.find((t) => t.id === s.turn?.teamId);
  if (!team) return 'Get ready...';
  if (!mine) return `${team.name} is taking aim...`;
  if (s.phase === 'retreat') return `${team.name}: retreat!`;
  if (s.phase === 'action') return `${team.name}: your turn`;
  return `${team.name}: incoming...`;
}

/** The in-match side of solo play: input, the control HUD and the menus. */
export interface MatchPlay {
  destroy(): void;
}

/** What match play needs. */
export interface MatchPlayDeps {
  root: HTMLElement;
  session: SoloSession;
  /** Called when the player asks to return to the title screen. */
  onQuit(): void;
  /** A solo trial: no research, no versus end bar, restart instead of a new map. */
  trial?: boolean;
  /** The TV's renderer, for the first-person view. */
  renderer?: MatchRenderer | undefined;
}

class SoloMatch {
  private s: State;
  private last = '';
  private readonly el = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly pass = document.createElement('div');
  private readonly tip = document.createElement('div');
  private readonly coach = createCoach(safeStorage());
  private tipFor = '';
  private blocked = false;
  private refusedUntil = 0;
  private readonly overlays: Overlays;
  private readonly aim: SoloAim;
  private readonly offs: (() => void)[] = [];
  private readonly controls = createTurnControls({
    send: (m) => commander(this.s, this.deps.session)?.send(m),
    now: () => performance.now(),
    every: (fn, ms) => {
      const h = window.setInterval(() => {
        fn();
        this.paint();
      }, ms);
      return () => window.clearInterval(h);
    },
    weapon: () => weapons.find((w) => w.id === this.s.selected),
    facing: () => this.aim.facing(),
    fired: (power) => this.s.lastPower.set(this.s.turn?.teamId ?? '', power),
    blocked: () => this.blocked,
    refused: () => {
      this.refusedUntil = performance.now() + 1200;
      this.paint();
    },
  });

  constructor(private readonly deps: MatchPlayDeps) {
    this.aim = createSoloAim(deps.session.match, deps.renderer);
    this.s = fresh(deps.session.match);
    this.el.className = 'lh';
    this.bar.className = 'lh-bar';
    this.pass.className = 'lh-pass';
    this.pass.hidden = true;
    this.tip.className = 'lh-tip';
    this.tip.hidden = true;
    this.el.append(this.bar, this.pass, this.tip);
    deps.root.append(this.el);
    this.overlays = createOverlays(this.el, {
      host: () => deps.session.players[0],
      researcher: () => commander(this.s, deps.session) ?? deps.session.players[0],
      research: (id) => ({
        setting: this.s.match.settings.research === 'fast' ? 'fast' : 'on',
        entry: this.s.research.get(deps.session.teams.get(id) ?? ''),
      }),
      quit: deps.onQuit,
      trial: deps.trial === true,
    });
    this.listen();
    const surface = document.getElementById('view') as HTMLElement;
    this.offs.push(
      bindInput(surface, {
        press: (a) => this.press(a),
        release: (a) => {
          // A shot counts once it is let go, so the charging hint stays while charging.
          if (a === 'fire') this.coach.did('fire');
          this.controls.release(a);
        },
        power: (delta) => {
          this.coach.did('aim');
          this.controls.adjust(delta);
        },
        drag: (dx, dy) => {
          this.coach.did('aim');
          this.controls.drag(dx, dy);
        },
      }),
    );
    const timer = window.setInterval(() => {
      this.controls.tick(TICK_MS / 1000);
      this.paint();
    }, TICK_MS);
    this.offs.push(() => window.clearInterval(timer));
    this.bar.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-weapon]')?.dataset['weapon'];
      (document.activeElement as HTMLElement | null)?.blur();
      if (id) this.select(id);
      const tech = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]')?.dataset['pick'];
      if (tech) commander(this.s, this.deps.session)?.send({ type: 'queueResearch', techId: tech });
    });
  }

  private listen(): void {
    const [host, ...rest] = this.deps.session.players;
    if (!host) return;
    this.offs.push(host.listen((m) => this.handle(m)));
    for (const p of [host, ...rest])
      this.offs.push(
        p.listen((m) => {
          if (m.type !== 'snapshot') return;
          const team = this.deps.session.teams.get(p.id);
          const entry = decodeSnapshot(m).teams?.find((t) => t.id === team);
          if (entry && team) this.s.research.set(team, entry);
        }),
      );
  }

  private handle(m: ServerMessage): void {
    const s = this.s;
    this.aim.handle(m);
    if (m.type === 'matchStarted') {
      this.s = fresh(m);
      this.overlays.close();
    } else if (m.type === 'turnStart') {
      s.turn = { teamId: m.teamId, playerId: m.activePlayerId };
      s.seconds = Math.round(m.durationMs / 1000);
      s.selected = null;
      s.phase = 'intro';
      if (this.deps.session.players.length > 1 && commander(s, this.deps.session))
        s.passUntil = performance.now() + PASS_MS;
    } else if (m.type === 'turnTimer') s.seconds = Math.ceil(m.remainingMs / 1000);
    else if (m.type === 'snapshot') this.phase(decodeSnapshot(m).turn.phase);
    else if (m.type === 'inventory')
      for (const t of m.teams) s.inventory.set(t.teamId, { stock: t.stock, locked: t.locked });
    else if (m.type === 'eventBatch') {
      for (const e of m.events) if (e.type === 'matchEnded') this.ended(e);
    }
  }

  private ended(e: object): void {
    const id = (e as { winnerTeamId?: string | null }).winnerTeamId;
    this.s.winner = this.s.match.teams.find((t) => t.id === id)?.name ?? null;
    this.controls.setActive(false);
    if (!this.deps.trial) this.overlays.showEnd(this.s.winner);
  }

  private phase(phase: string): void {
    const s = this.s;
    const before = s.phase;
    s.phase = phase;
    if (s.winner !== undefined) return;
    const mine = commander(s, this.deps.session) !== undefined && !this.overlays.open;
    const guided = weapons.find((w) => w.id === s.selected)?.motion?.kind === 'guided';
    const flying = (phase === 'fire' || phase === 'resolve') && guided;
    this.controls.setActive(mine && (phase === 'action' || flying), flying);
    if (mine && phase === 'action' && (before !== 'action' || s.selected === null)) {
      this.select(s.selected ?? defaultWeaponId(weapons, s.inventory.get(s.turn!.teamId) ?? null));
    }
  }

  private select(id: string | null): void {
    if (!id || !commander(this.s, this.deps.session)) return;
    this.s.selected = id;
    commander(this.s, this.deps.session)?.send({ type: 'selectWeapon', weaponId: id });
    this.controls.announce();
  }

  private cycle(step: number): void {
    const list = usable(this.s);
    const at = list.findIndex((w) => w.weapon.id === this.s.selected);
    const next = list[(at + step + list.length) % Math.max(1, list.length)];
    this.select(next?.weapon.id ?? null);
  }

  private press(a: Action): void {
    if (this.overlays.press(a)) return;
    const deed = deedOf(a);
    if (deed !== 'fire') this.coach.did(deed);
    if (a === 'research') return this.overlays.toggleResearch();
    if (a === 'menu') return this.overlays.toggleMenu();
    if (a === 'weaponNext') return this.cycle(1);
    if (a === 'weaponPrev') return this.cycle(-1);
    if (a.startsWith('slot')) {
      const list = usable(this.s);
      const at = list.findIndex((w) => w.weapon.id === this.s.selected);
      const pick = list[windowStart(list.length, Math.max(0, at)) + Number(a.slice(4)) - 1];
      return this.select(pick?.weapon.id ?? null);
    }
    this.controls.press(a);
  }

  private hud(): HudState {
    const s = this.s;
    const mine = commander(s, this.deps.session) !== undefined && s.winner === undefined;
    const team = s.match.teams.find((t) => t.id === s.turn?.teamId);
    return {
      status: statusLine(s, mine),
      colour: team?.colour ?? '#888',
      seconds: s.phase === 'action' ? s.seconds : null,
      mine,
      weapons: mine ? usable(s) : [],
      selected: s.selected,
      angle: this.controls.angle,
      power: this.controls.power,
      level: this.controls.level,
      aiming: this.controls.aiming,
      lastPower: s.lastPower.get(team?.id ?? ''),
      research: s.match.settings.research !== 'off',
      picks: mine ? researchPicks(s, team?.id) : [],
    };
  }

  private paint(): void {
    const state = this.hud();
    // The first-person view and crosshair hang off this.
    const aiming = state.mine && this.controls.aiming && this.s.phase === 'action';
    document.body.classList.toggle('solo-aiming', aiming);
    const { angle, yaw } = this.controls;
    this.aim.look(aiming && !this.overlays.open ? { angle, facing: yaw } : null);
    this.blocked = state.mine && this.s.phase === 'action' && this.shotIsBlocked();
    state.blocked = this.blocked;
    state.refused = performance.now() < this.refusedUntil;
    const html = this.s.winner === undefined ? hudMarkup(state) : '';
    if (html !== this.last) this.bar.innerHTML = this.last = html;
    const passing = performance.now() < this.s.passUntil;
    this.paintTip(state.mine && this.s.phase === 'action' && !passing);
    this.pass.hidden = !passing;
    if (passing) {
      this.pass.style.setProperty('--tc', state.colour);
      const name = this.s.match.teams.find((t) => t.id === this.s.turn?.teamId)?.name ?? '';
      const text = `<small>Pass the controls to</small>`;
      this.pass.innerHTML = `${text}${name.replace(/[<>&]/g, '')}`;
    }
  }

  private shotIsBlocked(): boolean {
    const weapon = weapons.find((w) => w.id === this.s.selected);
    if (!weapon) return false;
    const { angle, yaw, level } = this.controls;
    return this.aim.blocked({ angle, facing: yaw, power: this.controls.power ?? level }, weapon);
  }

  /** The next first-time hint, only while the player can act on it. */
  private paintTip(acting: boolean): void {
    const armed = usable(this.s).length > 0;
    const next = acting && armed && !this.overlays.open ? this.coach.current() : null;
    const off = this.s.match.settings.research === 'off';
    const hint = next && off ? { ...next, body: next.body.replace(RESEARCH_TIP, '') } : next;
    this.tip.hidden = !hint;
    if (!hint || hint.id === this.tipFor) return;
    this.tipFor = hint.id;
    this.tip.innerHTML = `<b>${hint.title}</b><span>${hint.body}</span>`;
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    document.body.classList.remove('solo-aiming');
    this.aim.dispose();
    this.controls.setActive(false);
    this.el.remove();
  }
}

/**
 * Starts controlling a running solo match.
 * @param deps root element, session and quit callback
 */
export function createMatchPlay(deps: MatchPlayDeps): MatchPlay {
  return new SoloMatch(deps);
}
