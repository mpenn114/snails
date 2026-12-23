import type { GameSnapshot, SimEvent } from '@snails/core';
import type { HudModel } from '../match/hud-model';
import { Announcer, topAnnouncement } from './announcer';
import { computeAwards, pickMvp } from './awards';
import type { Award } from './awards';
import { calloutHtml, createSlot, suddenDeathHtml, turnBannerHtml } from './banners';
import { damageSize, mountCombatText, type Projector } from './combat-text';
import { mountFeed, type FeedName } from './feed';
import { mountScoreboard } from './scoreboard';
import { esc } from './text';
import { mountTopBar } from './topbar';
import { MatchTracker } from './tracker';
import type { Moment, Roster } from './tracker-types';
import { VictoryScreen } from './victory';
import type { Winner } from './victory-html';

/** Camera actions the presentation asks the app for. */
export interface PresentationPorts {
  /** Cut to the winners for the victory moment (their living snails). */
  celebrate: (snailIds: string[]) => void;
}

/** Match facts needed by the presentation. */
export interface MatchFacts {
  roster: Roster;
  /** Round at which sudden death starts, or null. */
  suddenDeathRound: number | null;
}

/** Ms before a weapon callout can be replaced by the next announcer line. */
const SAY_MS = 4200;

/** Warning shown under the round counter as sudden death approaches. */
export function roundsWarning(round: number, at: number | null): string {
  if (at === null) return '';
  const left = at - round;
  if (left < 1 || left > 2) return '';
  return `Sudden death in ${left} ${left === 1 ? 'round' : 'rounds'}`;
}

/** Composes the broadcast HUD: scoreboard, banners, combat text, feed and victory sequence. */
export class Presentation {
  private readonly el: HTMLDivElement;
  private readonly board;
  private readonly top;
  private readonly turn;
  private readonly callout;
  private readonly say;
  private readonly sudden;
  private readonly frameEl: HTMLDivElement;
  private readonly chip: HTMLDivElement;
  private readonly feed;
  private readonly combat;
  private readonly victory;
  private tracker = new MatchTracker({ teams: [], snails: [] });
  private facts: MatchFacts = { roster: { teams: [], snails: [] }, suddenDeathRound: null };
  private turnKey = '';
  private model: HudModel | null = null;
  private ended = false;
  /** Snails currently dead, from events (a hatchling leaves the set when it returns). */
  private readonly dead = new Set<string>();
  private readonly extraAwards = new Map<string, Award>();
  private awardList: Award[] = [];
  private timeScale = 1;
  private stampUntil = 0;

  constructor(
    root: HTMLElement,
    private readonly ports: PresentationPorts,
    random: () => number = Math.random,
    private readonly announcer = new Announcer(random),
  ) {
    this.el = document.createElement('div');
    this.el.className = 'bc';
    this.el.hidden = true;
    root.appendChild(this.el);
    this.frameEl = this.add('');
    this.combat = mountCombatText(this.el);
    this.board = mountScoreboard(this.el);
    this.top = mountTopBar(this.el);
    this.chip = this.add('');
    this.feed = mountFeed(this.el);
    this.turn = createSlot(this.el);
    this.callout = createSlot(this.el);
    this.say = createSlot(this.el, 'say');
    this.sudden = createSlot(this.el);
    this.victory = new VictoryScreen(root, random);
  }

  private add(className: string): HTMLDivElement {
    const d = document.createElement('div');
    d.className = className;
    this.el.appendChild(d);
    return d;
  }

  /** Stops floating text ageing (screenshot harness). */
  freeze(): void {
    this.timeScale = 0;
  }

  /** A new match: fresh statistics and a clean screen. */
  start(facts: MatchFacts): void {
    this.extraAwards.clear();
    this.awardList = [];
    this.facts = facts;
    this.tracker = new MatchTracker(facts.roster);
    this.turnKey = '';
    this.stampUntil = 0;
    this.ended = false;
    this.dead.clear();
    this.model = null;
    this.el.classList.remove('over');
    this.victory.stop();
    this.feed.clear();
    this.combat.clear();
    for (const s of [this.turn, this.callout, this.say, this.sudden]) s.clear();
    this.frameEl.className = '';
    this.chip.className = '';
    this.chip.textContent = '';
  }

  /** Hides the in-match HUD; the end sequence (if running) stays on top of the lobby. */
  setVisible(visible: boolean): void {
    this.el.hidden = !visible;
    // Over the lobby the title and awards need a backdrop of their own.
    this.victory.overLobby(!visible);
    if (!visible && !this.ended) this.victory.stop();
  }

  /** Whether the end sequence is showing. */
  get celebrating(): boolean {
    return this.victory.active;
  }

  /** Adds a card from outside the match tracker (or replaces the one with the same id). */
  addAward(award: Award): void {
    this.extraAwards.set(award.id, award);
    const i = this.awardList.findIndex((a) => a.id === award.id);
    if (i >= 0) this.awardList[i] = award;
    else if (this.ended) this.awardList.push(award);
  }

  /** Skips to the awards, then to the lobby. */
  skip(): void {
    this.victory.next();
  }

  /** New HUD model: scoreboard, clock, wind, turn banner and winner. */
  update(m: HudModel): void {
    this.model = m;
    this.board.update(m.bars);
    this.top.update(m);
    if (!m.notice) this.warn(roundsWarning(m.round, this.facts.suddenDeathRound));
    const key = `${m.turnSnailId}:${m.round}`;
    if (m.turnSnailId && key !== this.turnKey && !this.ended && !m.winner) {
      this.turnKey = key;
      this.callout.clear();
      // The sudden death stamp has the middle of the screen to itself.
      if (performance.now() >= this.stampUntil)
        this.turn.show(
          turnBannerHtml({
            snail: m.turnSnail ?? '',
            team: m.turnTeam ?? '',
            colour: m.turnColour ?? '',
            round: m.round,
          }),
          2700,
        );
    }
    if (m.notice && !this.chip.classList.contains('sd-chip')) this.suddenDeath(m.notice);
    if (m.winner && !this.ended) this.end(m.winner);
  }

  private warn(text: string): void {
    this.chip.textContent = text;
    this.chip.className = text ? 'sd-warning plate' : '';
  }

  private suddenDeath(notice: string): void {
    this.chip.className = 'sd-chip';
    this.chip.textContent = 'Sudden death';
    this.frameEl.className = 'sd-frame';
    this.turn.clear();
    this.stampUntil = performance.now() + 3700;
    this.sudden.show(suddenDeathHtml(notice), 3700);
  }

  /** Feed every renderable snapshot. */
  snapshot(s: GameSnapshot): void {
    this.tracker.snapshot(s);
  }

  /** Feed every live event batch. */
  events(events: readonly SimEvent[]): void {
    const moments = this.tracker.events(events);
    for (const e of events) {
      if (e.type === 'snailDied') this.dead.add(e.snailId);
      else if (e.type === 'snailRespawned') this.dead.delete(e.snailId);
    }
    // Stray text from the last blast does not belong over the victory card.
    if (this.ended) return;
    for (const m of moments) this.show(m);
    const top = topAnnouncement(moments);
    if (top)
      this.say.show(
        `<span class="display">${esc(this.announcer.line(top.situation, top.snail))}</span>`,
        SAY_MS,
      );
  }

  private show(m: Moment): void {
    switch (m.type) {
      case 'damage':
        this.combat.add({
          kind: 'damage',
          text: `-${m.amount}`,
          ...(m.critical ? { caption: 'CRITICAL!', critical: true } : {}),
          position: m.position,
          size: damageSize(m.amount),
        });
        return;
      case 'heal':
        this.combat.add({ kind: 'heal', text: `+${m.amount}`, position: m.position, size: 3 });
        return;
      case 'splash':
        this.combat.add({ kind: 'splash', text: 'SPLASH!', position: m.position, size: 4 });
        return;
      case 'miss':
        this.combat.add({ kind: 'miss', text: 'MISS', position: m.position, size: 3.2 });
        return;
      case 'crate':
        this.combat.add({ kind: 'tag', text: m.text, position: m.position, size: 2.2 });
        return;
      case 'fired':
        this.turn.clear();
        this.callout.show(
          calloutHtml(m.weaponId, this.tracker.nameOf(m.snailId), this.colourOfSnail(m.snailId)),
          2900,
        );
        return;
      case 'kill':
        this.feed.add({
          killer: m.killerId ? this.feedName(m.killerId) : null,
          victim: this.feedName(m.victimId),
          weaponId: m.weaponId,
          cause: m.cause,
        });
        return;
      default:
    }
  }

  private colourOf = (teamId: string): string =>
    this.facts.roster.teams.find((t) => t.id === teamId)?.colour ?? '#888888';

  private colourOfSnail(id: string): string {
    return this.colourOf(this.tracker.teamOf(id) ?? '');
  }

  private feedName(id: string): FeedName {
    return { name: this.tracker.nameOf(id), colour: this.colourOfSnail(id) };
  }

  private end(winner: Winner): void {
    this.ended = true;
    for (const s of [this.turn, this.callout, this.sudden, this.say]) s.clear();
    this.combat.clear();
    this.frameEl.className = '';
    const stats = [...this.tracker.stats.values()];
    const team = this.facts.roster.teams.find((t) => t.colour === winner.colour);
    const winners = stats.filter((s) => s.teamId === team?.id);
    const roll = winners.map((s) => ({ name: s.name, alive: !this.dead.has(s.snailId) }));
    const alive = winners.filter((s) => !this.dead.has(s.snailId));
    // With nobody left standing the camera still visits the winners, not an empty sea.
    this.ports.celebrate((alive.length ? alive : winners).map((s) => s.snailId));
    this.el.classList.add('over');
    this.victory.start({
      winner,
      roll,
      mvp: pickMvp(stats),
      awards: (this.awardList = [...computeAwards(stats), ...this.extraAwards.values()]),
      colourOf: this.colourOf,
    });
  }

  /** Per frame: floating text follows the scene and the wind arrow follows the camera. */
  frame(dt: number, project: Projector, forward: { x: number; z: number }): void {
    if (this.el.hidden) return;
    this.combat.update(dt * this.timeScale, project);
    this.top.aimWind(forward);
  }

  /** Current model (for tests and tools). */
  get hud(): HudModel | null {
    return this.model;
  }
}
