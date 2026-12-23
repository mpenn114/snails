/** What this needs of a technology. */
interface AidTech {
  id: string;
  effects?: readonly { type: string; flag?: string }[] | undefined;
}

/**
 * What a team's research lets it see while aiming: nothing (crosshair, power and wind only),
 * the first stretch of the shot's path, or the whole shot with where it lands.
 */
export type AimAid = 'none' | 'sight' | 'full';

/** Tech flag showing the first stretch of the path. */
export const AIM_SIGHT_FLAG = 'fullAimPreview';
/** Tech flag showing the whole shot, its landing and its damage. */
export const AIM_ORACLE_FLAG = 'oraclePreview';
/** How much of the path the sight shows (metres along it). */
export const AIM_SIGHT_METRES = 12;

/** The aid a team has earned with the technologies it has completed. */
export function aimAidFor(
  researched: readonly string[] | undefined,
  technologies: readonly AidTech[],
): AimAid {
  const flags = new Set(
    technologies
      .filter((t) => researched?.includes(t.id))
      .flatMap((t) =>
        (t.effects ?? []).flatMap((e) => (e.type === 'setFlag' && e.flag ? [e.flag] : [])),
      ),
  );
  if (flags.has(AIM_ORACLE_FLAG)) return 'full';
  return flags.has(AIM_SIGHT_FLAG) ? 'sight' : 'none';
}

/**
 * The one rule for what aim hint may be drawn, on any screen: none without the tech, a path cut
 * at {@link AIM_SIGHT_METRES} with the sight, everything with the oracle.
 */
export function limitAimHint<T extends object>(
  aid: AimAid,
  hint: T | null,
): (T & { maxLength?: number }) | null {
  if (!hint || aid === 'none') return null;
  return aid === 'full' ? hint : { ...hint, maxLength: AIM_SIGHT_METRES };
}
