/** Team hats are cosmetic: they travel from the lobby to `matchStarted` and never reach the sim. */

/** The optional hat a team chose. */
export interface HatChoice {
  /** Chosen team hat; absent means a mix. */
  hat?: string;
}

/** One team of the `matchStarted` roster. */
export interface RosterTeam extends HatChoice {
  id: string;
  name: string;
  colour: string;
  snails: { id: string; name: string }[];
}

/** The `hat` field of a team in `matchStarted`, when it picked one. */
export function hatFields(
  teams: readonly (HatChoice & { id: string })[],
  teamId: string,
): HatChoice {
  const hat = teams.find((t) => t.id === teamId)?.hat;
  return hat ? { hat } : {};
}
