/** Options for {@link LoadHold}; the timers are injectable for tests. */
export interface LoadHoldOptions {
  /** Longest the match waits, ms; 0 does not wait at all. */
  capMs: number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (h: unknown) => void;
}

/**
 * Holds the start of a match until the screens that matter have finished loading. It only ever
 * delays: the cap starts the match whatever happens, and a client that leaves is not waited for.
 */
export class LoadHold {
  private readonly ready = new Set<string>();
  private timer: unknown = null;
  private over = false;

  /**
   * @param waitingFor ids of the connected clients to wait for, asked again on every change
   * @param go called once, when all are ready or the cap is reached
   */
  constructor(
    private readonly waitingFor: () => readonly string[],
    private readonly go: () => void,
    private readonly opts: LoadHoldOptions,
  ) {
    if (opts.capMs > 0)
      this.timer = (opts.setTimeout ?? setTimeout)(() => this.release(), opts.capMs);
  }

  /** True until the match has been started. */
  get holding(): boolean {
    return !this.over;
  }

  /** A client says it has loaded. */
  loaded(id: string): void {
    this.ready.add(id);
    this.check();
  }

  /** Starts the match if nobody is left to wait for; call after members connect or drop. */
  check(): void {
    if (this.over) return;
    if (this.opts.capMs <= 0 || this.waitingFor().every((id) => this.ready.has(id))) this.release();
  }

  /** Gives up without starting (the match was stopped). */
  cancel(): void {
    this.over = true;
    this.clear();
  }

  private release(): void {
    if (this.over) return;
    this.over = true;
    this.clear();
    this.go();
  }

  private clear(): void {
    if (this.timer !== null) (this.opts.clearTimeout ?? clearTimeout)(this.timer as never);
    this.timer = null;
  }
}
