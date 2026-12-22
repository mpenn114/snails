import { MATCH_PRESETS, matchingPreset } from '@snails/protocol';
import {
  CPU_CHARACTERS,
  HAT_CHOICES,
  MAP_CARDS,
  cpuCharacter,
  hatArtSvg,
  mapArtSvg,
} from '@snails/render';
import { DIFFICULTIES, MAX_HUMANS, setupBlocker, type SetupState } from './setup-model';

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const btn = (act: string, value: string, body: string, cls = '', label = ''): string =>
  `<button type="button" class="s-btn ${cls}" data-act="${act}" data-v="${value}"${label ? ` aria-label="${label}"` : ''}>${body}</button>`;

function hatButton(hat: string | null, i: number): string {
  const name = HAT_CHOICES.find((c) => c.id === hat)?.name ?? '';
  return btn(
    'hat',
    String(i),
    `${hatArtSvg(hat)}<small>Hat</small>`,
    's-hat',
    `Player ${i + 1} hat: ${name}`,
  );
}

function playersColumn(s: SetupState): string {
  const rows = s.humans
    .map(
      (n, i) =>
        `<div class="s-row"><span class="s-num">${i + 1}</span><input class="s-name" data-i="${i}" maxlength="16" value="${esc(n)}" aria-label="Player ${i + 1} team name">${hatButton(s.hats[i] ?? null, i)}${btn('reroll', String(i), '&#8635;', 's-icon', 'Random name')}</div>`,
    )
    .join('');
  const add = s.humans.length < MAX_HUMANS ? btn('addHuman', '', '+ Add a player', 's-wide') : '';
  const less = s.humans.length > 1 ? btn('removeHuman', '', 'Remove last', 's-wide s-quiet') : '';
  const tip =
    s.humans.length > 1
      ? 'Pass-and-play: take turns at this keyboard or gamepad.'
      : 'You against the CPU snails.';
  return `<section class="s-col"><h3>Players</h3>${rows}${add}${less}<p class="s-tip">${tip}</p></section>`;
}

function opponentsColumn(s: SetupState): string {
  const cards = CPU_CHARACTERS.map((c) =>
    btn(
      'addCpu',
      c.id,
      `<span class="s-art">${c.art}</span><span class="s-text"><b>${c.name} <i>${c.title}</i></b><small>${c.blurb}</small></span><span class="s-plus">+</span>`,
      's-cpu',
      `Add ${c.name}`,
    ),
  ).join('');
  const chosen = s.cpus
    .map((c, i) =>
      btn(
        'removeCpu',
        String(i),
        `<span class="s-art">${cpuCharacter(c.personality).art}</span><span>${cpuCharacter(c.personality).name}</span><span aria-hidden="true">&#10005;</span>`,
        's-chip',
        `Remove ${cpuCharacter(c.personality).name}`,
      ),
    )
    .join('');
  const levels = DIFFICULTIES.map((d) =>
    btn('difficulty', d, d, `s-seg${d === s.difficulty ? ' on' : ''}`),
  ).join('');
  return `<section class="s-col"><h3>CPU opponents</h3>${cards}
    <div class="s-segs">${levels}</div>
    <div class="s-chosen">${chosen || '<p class="s-tip">No CPUs yet.</p>'}</div></section>`;
}

function rulesColumn(s: SetupState): string {
  const active = matchingPreset(s.settings)?.id;
  const presets = MATCH_PRESETS.map((p) =>
    btn(
      'preset',
      p.id,
      `<b>${p.name}</b><small>${p.blurb}</small>`,
      `s-preset${p.id === active ? ' on' : ''}`,
    ),
  ).join('');
  const maps = MAP_CARDS.map((m) =>
    btn(
      'map',
      m.id,
      `${mapArtSvg(m.id)}<b>${m.name}</b>`,
      `s-map${m.id === s.settings.mapStyle ? ' on' : ''}`,
    ),
  ).join('');
  return `<section class="s-col s-rules"><h3>Game style</h3><div class="s-presets">${presets}</div>
    <h3>Map</h3><div class="s-maps">${maps}</div></section>`;
}

/**
 * The solo setup screen for a state.
 * @param s state
 * @param status error or progress text
 * @param busy disables Start while connecting
 */
export function setupHtml(s: SetupState, status = '', busy = false): string {
  const blocker = setupBlocker(s);
  const start = `<button type="button" class="s-btn s-start" data-act="start" data-v=""${blocker || busy ? ' disabled' : ''}>${busy ? 'Starting&hellip;' : 'Start the battle'}</button>`;
  return `<div class="s-card"><header><h2>Play on this computer</h2></header>
    <div class="s-cols">${playersColumn(s)}${opponentsColumn(s)}${rulesColumn(s)}</div>
    <footer>${btn('back', '', '&larr; Back', 's-quiet')}<p class="s-status" role="status">${esc(status || blocker || '')}</p>${start}</footer></div>`;
}
