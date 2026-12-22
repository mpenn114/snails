import { iconSvg } from '@snails/render';
import { techInfo } from '../controls/weapon-info';
import { BRANCH_COLOURS } from './research.css';
import { BRANCHES } from './research-model';
import type { BranchColumn, ResearchModel, TechCard } from './research-model';
import { NODE_CENTRE_PX, ROW_PX, layoutBranch } from './tree-layout';
import type { PlacedNode, TreeLink } from './tree-layout';
import { renderDetail } from './tech-detail';

/** Callbacks of the rendered screen. */
export interface ViewActions {
  queue(techId: string): void;
  cancel(techId: string): void;
  /** A node was tapped (opens its detail sheet), or the sheet was closed (null). */
  select(techId: string | null): void;
  /** Switches the branch shown on narrow screens. */
  showBranch(branch: string): void;
}

/** What the screen is looking at. */
export interface ViewState {
  branch: string;
  selected: string | null;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const turnsText = (n: number): string => `${n} turn${n === 1 ? '' : 's'}`;

function slot(
  s: { techId: string; name: string; turns: number },
  active: boolean,
  a: ViewActions,
): HTMLElement {
  const wrap = el('div', active ? 'rs-slot active' : 'rs-slot');
  wrap.innerHTML = iconSvg(`tech:${s.techId}`);
  const text = el('span', '', s.name);
  const when = active ? `Researching, ${turnsText(s.turns)} left` : `Next, ${turnsText(s.turns)}`;
  text.append(el('small', '', when));
  const x = el('button', '');
  x.type = 'button';
  x.innerHTML = iconSvg('ui:close');
  x.setAttribute('aria-label', `Cancel ${s.name}`);
  x.addEventListener('click', () => a.cancel(s.techId));
  wrap.append(text, x);
  return wrap;
}

/** The mark on a node's corner: price, tick, lock, queue position or turns left. */
function mark(c: TechCard, m: ResearchModel): string {
  if (c.state === 'researched') return iconSvg('ui:check');
  if (c.state === 'locked') return iconSvg('ui:lock');
  if (c.state === 'active') return `${m.active?.turns ?? c.turns}t`;
  if (c.state === 'queued') return `#${m.queue.findIndex((q) => q.techId === c.id) + 1}`;
  return `${iconSvg('ui:calcium')}${c.cost}`;
}

function node(p: PlacedNode, m: ResearchModel, a: ViewActions, selected: boolean): HTMLElement {
  const c = p.card;
  const affordable = c.state === 'available' && m.calcium >= c.cost;
  const b = el('button', `rs-card ${c.state}`);
  b.classList.toggle('affordable', affordable);
  b.classList.toggle('capstone', c.capstone);
  b.classList.toggle('sel', selected);
  b.type = 'button';
  b.dataset.tech = c.id;
  b.title = techInfo(c).lines.join('\n');
  b.style.left = `${p.x}%`;
  b.style.top = `${p.row * ROW_PX}px`;
  b.setAttribute(
    'aria-label',
    `${c.name}: ${affordable ? 'affordable' : c.state}, ${c.cost} calcium, ${turnsText(c.turns)}`,
  );
  b.innerHTML = `<span class="rs-orb">${iconSvg(`tech:${c.id}`)}<span class="rs-mark">${mark(c, m)}</span></span>`;
  if (c.state === 'active') {
    const done = 1 - (m.active?.turns ?? c.turns) / Math.max(1, c.turns);
    b.style.setProperty('--p', `${Math.max(8, Math.round(done * 100))}%`);
  }
  b.append(el('span', 'rs-label', c.name.replace('Great Spiral: ', '')));
  b.addEventListener('click', () => a.select(c.id));
  return b;
}

function connector(l: TreeLink): string {
  const y1 = l.from.row * ROW_PX + NODE_CENTRE_PX;
  const y2 = l.to.row * ROW_PX + NODE_CENTRE_PX;
  const mid = y2 - (ROW_PX - NODE_CENTRE_PX) / 2 - 6;
  const lit = l.from.card.state === 'researched' ? ' class="lit"' : '';
  return `<path${lit} d="M${l.from.x * 2} ${y1}C${l.from.x * 2} ${mid + 20} ${l.to.x * 2} ${mid - 20} ${l.to.x * 2} ${y2}" vector-effect="non-scaling-stroke"/>`;
}

function branch(col: BranchColumn, m: ResearchModel, a: ViewActions, v: ViewState): HTMLElement {
  const { nodes, links, rows } = layoutBranch(col);
  const panel = el('section', `rs-branch${v.branch === col.branch ? ' on' : ''}`);
  panel.style.setProperty('--b', BRANCH_COLOURS[col.branch]);
  const graph = el('div', 'rs-graph');
  graph.style.height = `${rows * ROW_PX}px`;
  graph.innerHTML = `<svg viewBox="0 0 200 ${rows * ROW_PX}" preserveAspectRatio="none" aria-hidden="true">${links.map(connector).join('')}</svg>`;
  for (const p of nodes) graph.append(node(p, m, a, v.selected === p.card.id));
  panel.append(el('h3', '', col.label), graph);
  return panel;
}

function tabs(a: ViewActions, v: ViewState): HTMLElement {
  const bar = el('div', 'rs-tabs');
  bar.setAttribute('role', 'tablist');
  for (const { branch: id, label } of BRANCHES) {
    const t = el('button', 'rs-tab', label);
    t.type = 'button';
    t.style.setProperty('--b', BRANCH_COLOURS[id]);
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-selected', String(v.branch === id));
    t.addEventListener('click', () => a.showBranch(id));
    bar.append(t);
  }
  return bar;
}

/** Removes everything {@link renderResearch} added. */
export function clearResearch(body: HTMLElement): void {
  body.querySelectorAll('.rs-queue,.rs-tabs,.rs-tree,.rs-scrim').forEach((e) => e.remove());
}

/** Re-renders the header, queue, tree and (if a node is selected) the detail sheet. */
export function renderResearch(
  body: HTMLElement,
  m: ResearchModel,
  a: ViewActions,
  v: ViewState,
): void {
  const scroll = body.querySelector('.rs-tree')?.scrollTop ?? 0;
  clearResearch(body);
  const queue = el('div', 'rs-queue');
  if (m.active) queue.append(slot(m.active, true, a));
  for (const q of m.queue) queue.append(slot(q, false, a));
  if (!m.active && m.queue.length === 0) {
    queue.append(el('span', 'rs-empty', 'Nothing in research: tap a tech to start'));
  }
  const tree = el('div', 'rs-tree');
  for (const col of m.columns) tree.append(branch(col, m, a, v));
  const calc = body.querySelector('.rs-calc');
  if (calc) {
    calc.innerHTML = `${iconSvg('ui:calcium')}<span></span><small></small>`;
    (calc.querySelector('span') as HTMLElement).textContent = `Calcium ${m.calcium}`;
    (calc.querySelector('small') as HTMLElement).textContent = `+${m.income} per turn`;
  }
  body.querySelector('.rs-head')?.after(queue, tabs(a, v), tree);
  tree.scrollTop = scroll;
  const card = m.columns.flatMap((c) => c.cards).find((c) => c.id === v.selected);
  if (card) body.append(renderDetail(card, m, a));
}
