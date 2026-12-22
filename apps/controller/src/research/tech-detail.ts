import { iconSvg } from '@snails/render';
import { BRANCH_COLOURS } from './research.css';
import { BRANCHES } from './research-model';
import type { ResearchModel, TechCard } from './research-model';
import type { ViewActions } from './research-view';

/** Label and behaviour of the sheet's main button for a tech. */
export function detailAction(
  c: TechCard,
  m: ResearchModel,
): { label: string; kind: 'queue' | 'cancel' | 'none' } {
  if (c.state === 'researched') return { label: 'Researched', kind: 'none' };
  if (c.state === 'locked') return { label: 'Locked', kind: 'none' };
  if (c.state === 'active') return { label: 'Stop researching', kind: 'cancel' };
  if (c.state === 'queued') return { label: 'Remove from queue', kind: 'cancel' };
  const busy = m.active !== null || m.queue.length > 0;
  return { label: busy ? 'Add to queue' : 'Research', kind: 'queue' };
}

/** The detail sheet of one tech: effect, cost, time, why it is locked, and the action button. */
export function renderDetail(c: TechCard, m: ResearchModel, a: ViewActions): HTMLElement {
  const scrim = document.createElement('div');
  scrim.className = 'rs-scrim';
  const sheet = document.createElement('div');
  sheet.className = 'rs-detail';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', c.name);
  sheet.style.setProperty('--b', BRANCH_COLOURS[c.branch]);
  const branch = BRANCHES.find((b) => b.branch === c.branch)?.label ?? '';
  const action = detailAction(c, m);
  sheet.innerHTML = `<button type="button" class="rs-btn rs-close rs-x" aria-label="Close details">${iconSvg('ui:close')}</button>
    <header>${iconSvg(`tech:${c.id}`)}<div><h3></h3><small></small></div></header><p class="rs-desc"></p>
    <div class="rs-chips"><span>${iconSvg('ui:calcium')}${c.cost} calcium</span><span>${iconSvg('ui:timer')}${c.turns} turn${c.turns === 1 ? '' : 's'}</span></div>
    <p class="rs-why"></p><button type="button" class="rs-go${action.kind === 'cancel' ? ' quiet' : ''}"></button>`;
  const set = (sel: string, text: string): void => {
    (sheet.querySelector(sel) as HTMLElement).textContent = text;
  };
  set('h3', c.name);
  set('header small', `${branch} · Tier ${c.tier}${c.capstone ? ' · one per team' : ''}`);
  set('.rs-desc', c.description);
  const short = c.state === 'available' && m.calcium < c.cost;
  const why = short ? `${c.cost - m.calcium} calcium short: research starts once you can pay` : '';
  set('.rs-why', c.state === 'locked' ? `Locked: ${c.reason ?? 'not yet'}` : why);
  const go = sheet.querySelector('.rs-go') as HTMLButtonElement;
  go.textContent = action.label;
  go.disabled = action.kind === 'none';
  go.addEventListener('click', () => {
    if (action.kind === 'queue') a.queue(c.id);
    else if (action.kind === 'cancel') a.cancel(c.id);
    a.select(null);
  });
  const close = (): void => a.select(null);
  sheet.querySelector('.rs-x')?.addEventListener('click', close);
  scrim.addEventListener('click', (e) => {
    if (e.target === scrim) close();
  });
  scrim.append(sheet);
  return scrim;
}
