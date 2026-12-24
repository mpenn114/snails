import type { TechnologyDefinition } from '@snails/core';
import { findMyTeam, findMyTeams } from '../controls/my-turn';
import type { ControllerClient } from '../net/client';
import { createNudge, nudgePicks } from './nudge';
import { createScout, renderScoutReport, type RivalReport } from './scout-report';
import { actingTeam, createHoldReveal } from './hold-reveal';
import type { HoldReveal } from './hold-reveal';
import { buildResearchModel } from './research-model';
import type { ResearchModel } from './research-model';
import { createResearchDom, wireHold } from './research-dom';
import type { ResearchDom } from './research-dom';
import { createResearchStore } from './research-store';
import type { ViewActions, ViewState } from './research-view';
import { clearResearch, renderResearch } from './research-view';

/** Who the phone is and whose turn it is, as the research screen needs it. */
interface Who {
  myTeams: string[];
  myTeam: string | null;
  activeTeam: string | null;
  hotSeat: boolean;
  /** A turn just began that warrants a reminder (cleared once shown). */
  due: boolean;
}

const picksOf =
  (store: ReturnType<typeof createResearchStore>, techs: readonly TechnologyDefinition[]) =>
  (id: string): TechnologyDefinition[] =>
    nudgePicks(store.setting, store.entry(id), techs);

const techName =
  (techs: readonly TechnologyDefinition[]) =>
  (id: string): string =>
    techs.find((t) => t.id === id)?.name ?? id;

/** A new turn hides a shared phone's private research again. */
function resetPrivate(hold: HoldReveal, view: ViewState, who: Who): void {
  hold.reset();
  view.selected = who.hotSeat ? null : view.selected;
}

/** The idle badge on the flask, and the once-a-turn suggestion card. */
function createReminder(
  parent: HTMLElement,
  dom: ResearchDom,
  queue: (techId: string) => void,
  who: Who,
  picks: (id: string) => TechnologyDefinition[],
): { update(id: string | null, open: boolean): void; dispose(): void } {
  const nudge = createNudge(parent, queue);
  return {
    update: (id, open) => {
      const found = id === null ? [] : picks(id);
      dom.button.classList.toggle('idle', found.length > 0);
      if (open || found.length === 0) return nudge.hide();
      if (!who.due) return;
      who.due = false;
      // A shared phone only gets the badge: the picks are private to one team.
      if (!who.hotSeat) nudge.show(found);
    },
    dispose: nudge.dispose,
  };
}

/**
 * Mounts the Research button (right column) and the full-screen research screen. Works at any
 * time during a match; hidden when research is off. In hot-seat the tree is hidden behind a
 * press-and-hold control and acts for the active team. Returns a disposer.
 */
export function mountResearch(
  parent: HTMLElement,
  client: ControllerClient,
  playerId: string | null,
  techs: readonly TechnologyDefinition[],
): () => void {
  const store = createResearchStore();
  const hold = createHoldReveal();
  const dom = createResearchDom(parent);
  const who: Who = { myTeams: [], myTeam: null, activeTeam: null, hotSeat: false, due: false };
  let open = false;
  const view: ViewState = { branch: 'weaponry', selected: null };
  const team = (): string | null =>
    actingTeam(who.hotSeat, who.myTeams, who.activeTeam, who.myTeam);
  const actions = researchActions(client, view, () => render());
  const paint = createPainter(dom, actions, view, who);
  const reminder = createReminder(parent, dom, actions.queue, who, picksOf(store, techs));
  const scout = createScout(client, store.entry, techName(techs), () => render());
  const render = (): void => {
    const id = team();
    const on = store.setting !== 'off' && id !== null;
    dom.button.style.display = on ? '' : 'none';
    reminder.update(id, open);
    if (!on && open) return setOpen(false);
    if (!open) return;
    const shown = id !== null && (!who.hotSeat || hold.revealed);
    const model =
      shown && id !== null
        ? buildResearchModel({ setting: store.setting, entry: store.entry(id), techs })
        : null;
    paint(model, shown, shown ? scout.report(id) : null);
  };
  function setOpen(v: boolean): void {
    open = v;
    view.selected = null;
    dom.screen.classList.toggle('open', v);
    hold.reset();
    render();
  }

  wireScreen(dom, hold, setOpen);
  const offHold = hold.onChange(render);
  const offs = subscribe(
    client,
    playerId,
    who,
    store,
    render,
    (toasts) => toasts.forEach(dom.say),
    techName(techs),
    () => resetPrivate(hold, view, who),
  );
  render();
  return () => {
    offs();
    offHold();
    reminder.dispose();
    scout.dispose();
    dom.dispose();
  };
}

/**
 * Draws the screen body, but only when something visible changed: snapshots arrive many times a
 * second and rebuilding the nodes would swallow taps.
 */
function createPainter(
  dom: ResearchDom,
  actions: ViewActions,
  view: ViewState,
  who: Who,
): (model: ResearchModel | null, shown: boolean, rivals: RivalReport[] | null) => void {
  let drawn = '';
  let unfolded = false;
  return (model, shown, rivals) => {
    const key = JSON.stringify([model, shown, view, who.hotSeat, rivals]);
    if (key === drawn) return;
    drawn = key;
    const calc = dom.screen.querySelector('.rs-calc');
    if (calc) calc.textContent = shown ? 'Research' : 'Research (private)';
    if (model) renderResearch(dom.screen, model, actions, view);
    else clearResearch(dom.screen);
    dom.screen.querySelector('.rs-scout')?.remove();
    if (model && rivals) {
      const card = renderScoutReport(rivals, unfolded, (open) => (unfolded = open));
      dom.screen.querySelector('.rs-queue')?.after(card);
    }
    if (who.hotSeat && dom.holdBtn.parentElement !== dom.screen) dom.screen.append(dom.holdBtn);
  };
}

/** Wires the open and close buttons and the hot-seat hold button. */
function wireScreen(dom: ResearchDom, hold: HoldReveal, setOpen: (v: boolean) => void): void {
  dom.button.addEventListener('click', () => setOpen(true));
  dom.closeBtn.addEventListener('click', () => setOpen(false));
  wireHold(dom.holdBtn, hold);
}

/** Button callbacks: send intents, or change what the screen shows. */
function researchActions(
  client: ControllerClient,
  view: ViewState,
  render: () => void,
): ViewActions {
  return {
    queue: (techId) => client.send({ type: 'queueResearch', techId }),
    cancel: (techId) => client.send({ type: 'cancelResearch', techId }),
    select: (id) => {
      view.selected = id;
      render();
    },
    showBranch: (branch) => {
      view.branch = branch;
      render();
    },
  };
}

/** Wires server messages into `who` and the store; returns an unsubscribe-all. */
function subscribe(
  client: ControllerClient,
  playerId: string | null,
  who: Who,
  store: ReturnType<typeof createResearchStore>,
  render: () => void,
  toast: (texts: string[]) => void,
  name: (id: string) => string,
  resetHold: () => void,
): () => void {
  const offs = [
    client.on('lobbyState', (s) => {
      who.myTeams = findMyTeams(playerId, s.players);
      who.myTeam = findMyTeam(playerId, s.players);
      render();
    }),
    client.on('matchStarted', (m) => {
      who.hotSeat = m.settings.controlMode === 'hotSeat';
    }),
    client.on('turnStart', (t) => {
      // As our wait begins (the turn after ours): never over the controls while we play.
      who.due = !who.myTeams.includes(t.teamId) && who.myTeams.includes(who.activeTeam ?? '');
      who.activeTeam = t.teamId;
      resetHold();
      render();
    }),
    client.on('snapshot', (s) => {
      store.applySnapshot(s);
      render();
    }),
    client.on('eventBatch', (b) => {
      toast(store.applyEvents(b.events, who.myTeams, name));
      if (b.events.some((e) => e.type.startsWith('research') || e.type === 'calciumChanged')) {
        render();
      }
    }),
  ];
  return () => offs.forEach((off) => off());
}
