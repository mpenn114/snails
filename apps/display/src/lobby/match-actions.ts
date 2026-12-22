/** What the TV can ask for once a match is over. */
export type MatchAction = 'rematch' | 'newMap' | 'lobby';

/** DOM event name carrying a {@link MatchAction} as `detail`. */
export const MATCH_ACTION_EVENT = 'snails:match-action';

/**
 * Hook for the victory and awards screen (or any other TV UI): asks the server for a rematch, a
 * new map or a return to the lobby. The front door forwards it over the TV's connection.
 * @param action what to do next
 * @param target event target (tests inject one)
 */
export function requestMatchAction(action: MatchAction, target: EventTarget = window): void {
  target.dispatchEvent(new CustomEvent<MatchAction>(MATCH_ACTION_EVENT, { detail: action }));
}
