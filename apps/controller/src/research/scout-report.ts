import { weapons } from '@snails/content-base';
import { iconSvg } from '@snails/render';
import { trackInventory } from '../controls/inventory-tracker';
import type { ControllerClient } from '../net/client';
import type { InventoryView, WireTeamEntry } from '@snails/protocol';

/** Flags that open the report (Scouting Mist, and everything with the Oracle). */
const SEES_RESEARCH = ['seeOpponentResearch', 'seeAll'];

/** What Scouting Mist shows about one rival. */
export interface RivalReport {
  name: string;
  colour: string;
  /** Limited weapons the rival can still fire. */
  ammo: { weaponId: string; name: string; left: number }[];
  /** Names of the tech in research and the one queued after it. */
  now: string | null;
  next: string | null;
}

/** What the report is built from. */
export interface ScoutInput {
  myTeam: string | null;
  teams: ReadonlyMap<string, { name: string; colour: string }>;
  entry(teamId: string): WireTeamEntry | undefined;
  inventory(teamId: string): InventoryView | null;
  techName(id: string): string;
  weaponName(id: string): string;
}

/** The rivals' plans, or null when this phone's team has no way of seeing them. */
export function scoutReport(input: ScoutInput): RivalReport[] | null {
  const { myTeam } = input;
  const mine = myTeam === null ? undefined : input.entry(myTeam);
  if (!mine?.flags?.some((f) => SEES_RESEARCH.includes(f))) return null;
  return [...input.teams]
    .filter(([id]) => id !== myTeam)
    .map(([id, team]) => {
      const inventory = input.inventory(id);
      const research = input.entry(id)?.research;
      const [now, next] = [
        ...(research?.active ? [research.active.techId] : []),
        ...(research?.queue ?? []),
      ];
      return {
        ...team,
        ammo: Object.entries(inventory?.stock ?? {})
          .filter(([weaponId, left]) => left > 0 && !inventory?.locked[weaponId])
          .map(([weaponId, left]) => ({ weaponId, name: input.weaponName(weaponId), left })),
        now: now === undefined ? null : input.techName(now),
        next: next === undefined ? null : input.techName(next),
      };
    });
}

function line(tag: string, cls: string, text: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

/**
 * The report as a folding card.
 * @param rivals from {@link scoutReport}
 * @param open whether it starts unfolded
 * @param toggled hears the player fold or unfold it, so a redraw can keep it that way
 */
export function renderScoutReport(
  rivals: readonly RivalReport[],
  open: boolean,
  toggled: (open: boolean) => void,
): HTMLElement {
  const box = document.createElement('details');
  box.className = 'rs-scout';
  box.open = open;
  box.append(line('summary', '', 'Scouting report'));
  box.addEventListener('toggle', () => toggled(box.open));
  for (const r of rivals) {
    const row = line('div', 'rs-rival', '');
    row.style.setProperty('--tc', r.colour);
    const plan = [r.now ? `Researching ${r.now}` : 'Not researching'];
    if (r.next) plan.push(`next ${r.next}`);
    const ammo = line('div', 'rs-ammo', r.ammo.length > 0 ? '' : 'No limited ammo');
    for (const a of r.ammo) {
      const chip = line('span', '', '');
      chip.innerHTML = iconSvg(a.weaponId);
      chip.title = a.name;
      chip.setAttribute('aria-label', `${a.name}: ${a.left}`);
      chip.append(`\u00d7${a.left}`);
      ammo.append(chip);
    }
    row.append(line('b', '', r.name), line('small', '', plan.join(', ')), ammo);
    box.append(row);
  }
  return box;
}

/** The report for this phone, kept up to date from the server's messages. */
export interface Scout {
  report(myTeam: string | null): RivalReport[] | null;
  dispose(): void;
}

/**
 * Follows the team names and weapon stock the report needs.
 * @param onChange called when a redraw may be due
 */
export function createScout(
  client: ControllerClient,
  entry: ScoutInput['entry'],
  techName: ScoutInput['techName'],
  onChange: () => void,
): Scout {
  const teams = new Map<string, { name: string; colour: string }>();
  const inventory = trackInventory(client);
  inventory.onChange(onChange);
  const off = client.on('matchStarted', (m) => {
    teams.clear();
    for (const t of m.teams) teams.set(t.id, { name: t.name, colour: t.colour });
  });
  return {
    report: (myTeam) =>
      scoutReport({
        myTeam,
        teams,
        entry,
        inventory: inventory.of,
        techName,
        weaponName: (id) => weapons.find((w) => w.id === id)?.name ?? id,
      }),
    dispose() {
      off();
      inventory.dispose();
    },
  };
}
