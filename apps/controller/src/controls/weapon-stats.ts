import { areas, statuses, subMunitions } from '@snails/content-base';
import type { WeaponLike } from '@snails/protocol';

/** Headline numbers of a weapon, for the arsenal cards. */
export interface WeaponStats {
  /** Highest damage of one hit (0 when the weapon hurts nobody). */
  damage: number;
  /** Hits per use (pattern, line or sub-munitions, else one). */
  hits: number;
  /** Whether `damage` recurs every turn (clouds, salt). */
  perTurn: boolean;
  /** Largest area of effect in metres. */
  radius: number;
  /** How strongly wind pushes it (0 and up). */
  wind: number;
}

/** Picker tabs. */
export const WEAPON_TABS = [
  { id: 'all', label: 'All' },
  { id: 'blast', label: 'Blasts' },
  { id: 'close', label: 'Close' },
  { id: 'special', label: 'Special' },
] as const;

/** Id of a picker tab. */
export type WeaponTab = (typeof WEAPON_TABS)[number]['id'];

/** Which tab (besides "All") lists a weapon of this category. */
export function weaponTab(category: string | undefined): Exclude<WeaponTab, 'all'> {
  if (category === 'melee' || category === 'digger') return 'close';
  if (category === 'special' || category === 'utility') return 'special';
  return 'blast';
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
type Rec = Record<string, unknown>;

/** Damage over time of a lingering area (directly or through the status it applies). */
function scanArea(areaId: unknown, out: WeaponStats): void {
  const area = areas.find((a) => a.id === areaId) as Rec | undefined;
  if (!area) return;
  const applied = (area.applyStatus as { statusId?: string } | undefined)?.statusId;
  const status = statuses.find((s) => s.id === applied) as Rec | undefined;
  const damage = num(area.perTurnDamage) || num(status?.perTurnDamage);
  out.radius = Math.max(out.radius, num(area.defaultRadius));
  if (damage > out.damage) {
    out.damage = damage;
    out.perTurn = true;
  }
}

/** Follows a `spawn` effect into the area or sub-munition it creates. */
function scanSpawn(spawn: Rec, out: WeaponStats): void {
  if (spawn.what === 'area') return scanArea(spawn.areaId, out);
  const child = subMunitions.find((w) => w.id === spawn.weaponId);
  if (!child) return;
  // The card shows one sub-munition times their number, not the bigger blast that released them.
  if (num(spawn.count) > 1) out.damage = 0;
  scan(child.effects, out);
  out.hits = Math.max(out.hits, num(spawn.count));
}

function scan(effects: readonly unknown[] | undefined, out: WeaponStats): void {
  for (const raw of effects ?? []) {
    if (typeof raw !== 'object' || raw === null) continue;
    const e = raw as Rec;
    if (e.type === 'damage') out.damage = Math.max(out.damage, num(e.maxDamage));
    if (e.type !== 'fill') out.radius = Math.max(out.radius, num(e.radius), num(e.triggerRadius));
    const line = e.line as { count?: unknown } | undefined;
    if (line) out.hits = Math.max(out.hits, num(line.count));
    if (e.type === 'spawn' && e.spawn) scanSpawn(e.spawn as Rec, out);
    if (Array.isArray(e.effects)) scan(e.effects, out);
  }
}

/** Damage, hit count, area and wind sensitivity read from the weapon definition. */
export function weaponStats(w: WeaponLike): WeaponStats {
  const out: WeaponStats = {
    damage: 0,
    hits: w.pattern?.count ?? 1,
    perTurn: false,
    radius: w.melee?.reach ?? 0,
    wind: num(w.launch?.windScale),
  };
  scan(w.effects, out);
  return out;
}
