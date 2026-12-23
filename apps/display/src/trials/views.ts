import { trialChapters, trials } from '@snails/content-base';
import type { TrialDefinition } from '@snails/core';
import { iconSvg } from '@snails/render';
import type { TrialState } from '@snails/protocol';
import { isUnlocked, type Progress } from './progress';

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const STAR =
  '<path d="M12 2l3 6.4 7 .9-5.1 4.8 1.3 6.9L12 17.6 5.8 21l1.3-6.9L2 9.3l7-.9z" stroke-width="1.6" stroke-linejoin="round"/>';

/** Three stars, `n` of them lit. */
export function starsHtml(n: number): string {
  const star = (i: number): string =>
    `<svg viewBox="0 0 24 24" class="${i < n ? 'lit' : ''}" style="--i:${i}" aria-hidden="true">${STAR}</svg>`;
  return `<span class="t-stars" role="img" aria-label="${n} of 3 stars">${star(0)}${star(1)}${star(2)}</span>`;
}

/** "1 shot", "2 turns", "40 health". */
export function counted(n: number, metric: TrialDefinition['par']['metric']): string {
  return `${n} ${n === 1 && metric !== 'health' ? metric.slice(0, -1) : metric}`;
}

/** What the par metric counts, for a threshold such as "2 shots or fewer". */
export function parText(def: TrialDefinition, limit: number): string {
  if (def.par.metric === 'health') return `${limit}+ health left`;
  const unit = def.par.metric === 'shots' ? 'shot' : 'turn';
  return `${limit} ${unit}${limit === 1 ? '' : 's'} or fewer`;
}

/** The one-line goal of a trial. */
export function goalText(def: TrialDefinition): string {
  switch (def.objective.type) {
    case 'destroy':
      return 'Knock out every target';
    case 'drown':
      return 'Send every target for a swim';
    case 'oneShot':
      return 'Clear every target with a single shot';
    case 'reach':
      return 'Get your snail to the marked spot';
    case 'survive':
      return `Stay alive for ${def.objective.turns} turns as the water rises`;
  }
}

function card(def: TrialDefinition, i: number, progress: Progress, selected: string): string {
  const open = isUnlocked(trials, progress, i);
  const stars = progress[def.id]?.stars ?? 0;
  return `<button type="button" class="s-btn t-card${def.id === selected ? ' on' : ''}" data-trial="${def.id}"${open ? '' : ' disabled'}
    aria-label="${esc(def.title)}${open ? '' : ' (locked)'}"><b>${i + 1}</b><span>${open ? esc(def.title) : 'Locked'}</span>${starsHtml(stars)}</button>`;
}

function chapters(progress: Progress, selected: string): string {
  return trialChapters
    .map((c) => {
      const cards = trials
        .map((t, i) => (t.chapter === c.chapter ? card(t, i, progress, selected) : ''))
        .join('');
      return `<section><h3>${c.chapter}. ${esc(c.title)} <small>${esc(c.blurb)}</small></h3><div class="t-row">${cards}</div></section>`;
    })
    .join('');
}

function briefing(def: TrialDefinition, progress: Progress, weaponNames: string): string {
  const best = progress[def.id];
  const scored = best ? `Best: ${counted(best.score, def.par.metric)}` : 'Not cleared yet';
  return `<h3>${esc(def.title)}</h3>${starsHtml(best?.stars ?? 0)}<p class="t-brief">${esc(def.brief)}</p>
    <p class="t-goal">${iconSvg('ui:trophy', { size: 28 })}<span>${esc(goalText(def))}</span></p>
    <ul class="t-par"><li>${starsHtml(3)} ${parText(def, def.par.three)}</li><li>${starsHtml(2)} ${parText(def, def.par.two)}</li></ul>
    <p class="t-hint">${esc(def.hint)}</p><p class="t-kit">${esc(weaponNames)}</p><p class="t-best">${esc(scored)}</p>`;
}

/** What the level select shows. */
export interface SelectModel {
  progress: Progress;
  selected: TrialDefinition;
  daily: TrialDefinition | null;
  weaponNames: string;
  status: string;
  busy: boolean;
}

/** The level select with the briefing of the selected trial. */
export function selectHtml(m: SelectModel): string {
  const day = m.daily;
  const daily = day
    ? `<button type="button" class="s-btn t-daily${day.id === m.selected.id ? ' on' : ''}" data-trial="${day.id}"><b>Daily challenge</b><span>${esc(day.title)}</span>${starsHtml(m.progress[day.id]?.stars ?? 0)}</button>`
    : '';
  return `<div class="s-card t-screen"><header><h2>Trials</h2>${daily}</header>
    <div class="t-cols"><div class="t-list">${chapters(m.progress, m.selected.id)}</div>
    <aside>${briefing(m.selected, m.progress, m.weaponNames)}</aside></div>
    <footer><button type="button" class="s-btn s-quiet" data-act="back">&larr; Back</button><p class="s-status" role="status">${esc(m.status)}</p>
    <button type="button" class="s-btn s-start" data-act="play"${m.busy ? ' disabled' : ''}>${m.busy ? 'Starting&hellip;' : 'Play'}</button></footer></div>`;
}

/** The objective tracker shown during a trial. */
export function trackerHtml(def: TrialDefinition, s: TrialState | null): string {
  const bits: string[] = [];
  if (def.objective.type === 'survive')
    bits.push(`Turn ${s?.turns ?? 1} of ${def.objective.turns}`);
  else if (def.objective.type !== 'reach')
    bits.push(`Targets ${s ? s.targets - s.targetsLeft : 0}/${s?.targets ?? def.targets.length}`);
  if (def.par.metric === 'health') bits.push(`Health ${s?.health ?? 100}`);
  else
    bits.push(
      `${def.par.metric === 'shots' ? 'Shots' : 'Turn'} ${s?.[def.par.metric] ?? (def.par.metric === 'turns' ? 1 : 0)}`,
    );
  return `<b>${esc(def.title)}</b><span class="t-goalline">${esc(goalText(def))}</span><span>${bits.join(' &middot; ')}</span>
    <span class="t-target">${starsHtml(3)} ${parText(def, def.par.three)}</span>`;
}

/** The win or lose panel. */
export function resultHtml(def: TrialDefinition, s: TrialState, hasNext: boolean): string {
  const won = s.status === 'won';
  const button = (act: string, label: string, primary = false): string =>
    `<button type="button" class="s-btn${primary ? ' primary' : ''}" data-act="${act}">${label}</button>`;
  const line = won
    ? `${def.par.metric === 'health' ? `${s.health} health left` : counted(s[def.par.metric], def.par.metric)} &middot; 3 stars: ${parText(def, def.par.three)}`
    : esc(def.hint);
  return `<div class="lh-box t-result ${won ? 'won' : 'lost'}" role="dialog" aria-label="${won ? 'Trial cleared' : 'Trial failed'}">
    <h2>${won ? 'Cleared!' : 'So close&hellip;'}</h2>${starsHtml(s.stars)}<p>${line}</p>
    <div class="t-actions">${won && hasNext ? button('next', 'Next trial', true) : ''}${button('retry', 'Retry', !(won && hasNext))}${button('list', 'All trials')}${button('title', 'Title screen')}</div></div>`;
}
