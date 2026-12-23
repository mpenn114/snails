/**
 * Keeps "it is your turn" signals back while the loading screen covers the phone. There is one
 * screen per page, so the gate is shared module state.
 */

/** The gate never stays shut longer than this, ms. */
export const GATE_LIMIT_MS = 15_000;

let waiting: (() => void)[] | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Shuts the gate: a match has started loading. Anything queued for an earlier one is dropped. */
export function closeLoadGate(): void {
  clearTimeout(timer);
  waiting = [];
  timer = setTimeout(openLoadGate, GATE_LIMIT_MS);
}

/** Opens the gate and runs what was waiting. */
export function openLoadGate(): void {
  clearTimeout(timer);
  const run = waiting ?? [];
  waiting = null;
  for (const fn of run) fn();
}

/** Runs `fn` now, or once the loading screen has gone. */
export function whenLoaded(fn: () => void): void {
  if (waiting) waiting.push(fn);
  else fn();
}
