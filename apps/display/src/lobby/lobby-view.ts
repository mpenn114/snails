import { lobbyPace } from '@snails/protocol';
import type { LobbyPlayer, MatchSettings } from '@snails/protocol';
import { matchingPreset } from '@snails/protocol';
import {
  cpuCharacter,
  logoHtml,
  mapArtSvg,
  MAP_CARDS,
  teamMarkerHtml,
  hatArtSvg,
} from '@snails/render';
import { hatEarned } from '../profile/store';
import { readyCount } from './lobby-logic';
import { injectDisplayMenuStyles } from './lobby-css';
import { encodeQr, qrToSvg } from './qr';

/** Data the title screen renders. */
export interface LobbyModel {
  roomCode: string;
  joinUrl: string | undefined;
  players: LobbyPlayer[];
  settings: MatchSettings;
}

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Things a snail shouts when it joins. */
const GREETINGS = [
  'Slime time!',
  'Reporting in!',
  'Watch my shell!',
  'Salt me not!',
  'Fear the foot!',
  'Slow but deadly!',
];
/** Card slots kept visible so the column never looks empty. */
const MIN_SLOTS = 6;

function qrSvg(url: string | undefined): string {
  if (!url) return '';
  try {
    return qrToSvg(encodeQr(url));
  } catch {
    return '';
  }
}

function safeColour(c: string | null): string {
  return c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#555';
}

/** A shell-coloured snail avatar (CPU teams show their character instead). */
function avatar(p: LobbyPlayer, colour: string): string {
  if (p.cpu) return cpuCharacter(p.cpu.personality).art;
  return (
    '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
    '<path d="M4 58c2-10 10-8 26-8 6 0 8-10 9-18 1-9 6-13 13-13s10 5 10 12c0 14-6 27-20 27z" fill="#b6e067" stroke="#1b1230" stroke-width="3"/>' +
    '<circle cx="45" cy="14" r="7" fill="#fff" stroke="#1b1230" stroke-width="2.5"/><circle cx="58" cy="17" r="6" fill="#fff" stroke="#1b1230" stroke-width="2.5"/>' +
    '<circle cx="46" cy="15" r="3" fill="#1b1230"/><circle cx="58" cy="18" r="2.6" fill="#1b1230"/>' +
    `<circle cx="24" cy="34" r="21" fill="${colour}" stroke="#1b1230" stroke-width="3"/>` +
    '<path d="M24 34a4 4 0 1 1 4 4a8 8 0 1 1-8-8a12 12 0 1 1 12 12a17 17 0 0 1-24-2" fill="none" stroke="#1b1230" stroke-width="2.5" opacity=".55"/></svg>'
  );
}

function stateBadge(p: LobbyPlayer): string {
  const state = p.connected ? (p.ready ? 'ready' : 'waiting') : 'offline';
  const label = p.cpu ? 'CPU' : state === 'waiting' ? 'getting ready' : state;
  return `<span class="state ${state}">${label}</span>`;
}

/** One player card: avatar, team name, player, state and the snail names that will play. */
/** The team's chosen hat, perched on its card portrait. */
function hatBadge(hat: string | undefined): string {
  return hat ? `<span class="hat${hatEarned(hat) ? ' gold' : ''}">${hatArtSvg(hat)}</span>` : '';
}

function teamCard(p: LobbyPlayer, snails: number, index: number, fresh: boolean): string {
  const colour = safeColour(p.colour);
  const names = (p.snailNames ?? []).slice(0, snails);
  const roll = names.length
    ? `<ul class="snails">${names.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`
    : '';
  const who = p.cpu
    ? `<div class="who">${esc(cpuCharacter(p.cpu.personality).title)} &middot; ${esc(p.cpu.difficulty)}</div>`
    : `<div class="who">${esc(p.name)}</div>`;
  const hello = fresh ? `<span class="hello">${GREETINGS[index % GREETINGS.length]}</span>` : '';
  return `<section class="team${fresh ? ' fresh' : ''}" style="--tc:${colour};--n:${index}">
    <div class="avatar">${avatar(p, colour)}${hatBadge(p.hat)}</div><div class="team-body">
    <div class="team-head">${teamMarkerHtml(p.colour)}<span class="team-name">${esc(p.teamName || p.name)}</span></div>
    ${who}${roll}</div>${stateBadge(p)}${hello}</section>`;
}

/** The player column: cards for everyone plus placeholders for free seats. */
export function playersHtml(m: LobbyModel, fresh: ReadonlySet<string> = new Set()): string {
  const ctl = m.players.filter((p) => p.role === 'controller');
  const cards = ctl
    .map((p, i) => teamCard(p, m.settings.snailsPerTeam, i, fresh.has(p.id)))
    .join('');
  const ghosts = Array.from(
    { length: Math.max(0, MIN_SLOTS - ctl.length) },
    () => '<section class="team ghost"><span>Waiting for a snail&hellip;</span></section>',
  ).join('');
  const { ready, total } = readyCount(m.players);
  return `<h2>Players ${total ? `<span class="count">${ready}/${total} ready</span>` : ''}</h2>
    <div class="teams crowded">${cards}${ghosts}</div>`;
}

/** The join panel: QR code, room code and address. */
export function joinHtml(m: LobbyModel): string {
  const url = m.joinUrl ? `<p class="url">${esc(m.joinUrl.replace(/^https?:\/\//, ''))}</p>` : '';
  return `${m.joinUrl ? `<div class="qr">${qrSvg(m.joinUrl)}</div>` : ''}
    <div class="join-text"><p class="label">Join on your phone</p>
    <p class="step">Scan, or open the address and enter</p>
    <div class="code">${esc(m.roomCode)}</div>${url}</div>`;
}

/** A newcomer's first turn in five lines, in the same words the phone uses. */
const HOW_TO_PLAY = `<h2>Your first turn</h2><ol>
  <li><b>Walk</b> with the stick</li><li>Tap <b>Aim</b></li><li><b>Drag</b> to look around</li>
  <li>Slide for <b>power</b></li><li>Tap <b>Fire</b></li></ol>`;

/** The chosen rules: preset, map and the two numbers people care about. */
export function rulesHtml(s: MatchSettings, players: LobbyModel['players'] = []): string {
  const pace = lobbyPace(s, players);
  const teams = pace.teams > 2 ? `, ${pace.teams} teams` : '';
  const sudden =
    pace.suddenDeathRound === null ? '' : ` &middot; sudden death round ${pace.suddenDeathRound}`;
  const preset = matchingPreset(s)?.name ?? 'Custom';
  const map = MAP_CARDS.find((c) => c.id === s.mapStyle)?.name ?? s.mapStyle;
  return `<div class="thumb">${mapArtSvg(s.demo ? 'random' : s.mapStyle)}</div>
    <div><b>${esc(preset)} &middot; ${esc(s.demo ? 'Weapons demo' : map)}</b>
    <span>${s.snailsPerTeam} snails a team${teams} &middot; ${pace.turnTimeSeconds} s turns${sudden}</span></div>`;
}

const TRIALS_BUTTON = `<button type="button" class="trials-btn"><span class="big">Trials</span>
  <span class="small">24 puzzles &middot; daily challenge</span></button>`;

const SOLO_BUTTON = `<button type="button" class="solo-btn"><span class="big">Play on this computer</span>
  <span class="small">Mouse, keyboard or gamepad &middot; versus CPUs or pass-the-controls</span></button>`;

/** The title screen markup for a model. */
export function lobbyHtml(m: LobbyModel, fresh: ReadonlySet<string> = new Set()): string {
  return `<nav class="title-links"><button type="button" class="trophy-btn">Trophy shell</button><button type="button" class="about-btn">Credits</button></nav><header class="title-logo">${logoHtml('Slow. Slimy. Explosive.')}</header>
    <section class="players">${playersHtml(m, fresh)}</section>
    <section class="join-panel">${joinHtml(m)}</section>
    <aside class="howto">${HOW_TO_PLAY}</aside>
    <footer class="title-bar">${SOLO_BUTTON}${TRIALS_BUTTON}<div class="rules">${rulesHtml(m.settings, m.players)}</div></footer>`;
}

/** The title screen handle. */
export interface LobbyScreen {
  update(m: LobbyModel): void;
  hide(): void;
  /** Sets what the "Play on this computer" button does. */
  onSolo(fn: () => void): void;
  /** Sets what the "Trials" button does. */
  onTrials(fn: () => void): void;
  onTrophies(fn: () => void): void;
  onAbout(fn: () => void): void;
}

/** Updates only the regions that changed, so animations do not restart on every roster message. */
function patch(el: HTMLElement, sel: string, html: string, last: Map<string, string>): void {
  if (last.get(sel) === html) return;
  last.set(sel, html);
  const region = el.querySelector(sel);
  if (region) region.innerHTML = html;
}

/** Thin DOM title screen on the TV; re-renders from a model. */
export function mountLobbyScreen(root: HTMLElement): LobbyScreen {
  injectDisplayMenuStyles(document);
  const el = document.createElement('div');
  el.className = 'lobby';
  el.hidden = true;
  root.appendChild(el);
  const last = new Map<string, string>();
  let seen = new Set<string>();
  let built = false;
  let solo = (): void => {};
  let trialsFn = (): void => {};
  const links = new Map<string, () => void>();
  el.addEventListener('click', (e) => {
    for (const [sel, fn] of links) if ((e.target as HTMLElement).closest(sel)) fn();
    if ((e.target as HTMLElement).closest('.solo-btn')) solo();
    if ((e.target as HTMLElement).closest('.trials-btn')) trialsFn();
  });
  return {
    update: (m) => {
      el.hidden = false;
      const ids = m.players.filter((p) => p.role === 'controller').map((p) => p.id);
      const fresh = new Set(ids.filter((id) => !seen.has(id)));
      seen = new Set(ids);
      if (!built) {
        built = true;
        el.innerHTML = lobbyHtml(m, fresh);
        return;
      }
      patch(el, '.players', playersHtml(m, fresh), last);
      patch(el, '.join-panel', joinHtml(m), last);
      patch(el, '.rules', rulesHtml(m.settings, m.players), last);
    },
    hide: () => {
      el.hidden = true;
      seen = new Set();
      built = false;
      last.clear();
    },
    onTrophies: (fn) => void links.set('.trophy-btn', fn),
    onAbout: (fn) => void links.set('.about-btn', fn),
    onTrials: (fn) => {
      trialsFn = fn;
    },
    onSolo: (fn) => {
      solo = fn;
    },
  };
}
