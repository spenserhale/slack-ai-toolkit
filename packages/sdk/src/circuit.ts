/** Cool-downs in milliseconds when Slack does not say how long to wait. The last one repeats. */
const DEFAULT_COOLDOWNS_MS: readonly [number, ...number[]] = [60_000, 300_000];

/** Failures in a row that open a circuit. */
const FAILURES_TO_OPEN = 5;

/** How long a probe keeps other calls out. After that another call may probe. */
const PROBE_LEASE_MS = 1000;

/** Why a circuit opened. */
export type CircuitReason = "rate_limited" | "failing";

/** What one request showed about Slack. `waitMs` is how long Slack asked callers to wait. */
export type Outcome =
  | { kind: "healthy" }
  | { kind: "rate_limited"; waitMs: number | undefined }
  | { kind: "failed"; waitMs: number | undefined };

/** Answer to "may I send a request now?". */
export type Admission =
  | { kind: "send"; settle: (outcome: Outcome) => void }
  | { kind: "open"; waitMs: number; reason: CircuitReason };

/**
 * Circuit breaker for one Web API method.
 *
 * A rate limit opens it at once, and several failures in a row open it too. After the cool-down one
 * call goes through as a probe. A healthy answer closes the circuit, and anything that would have
 * opened it opens it again.
 *
 * A probe holds a short lease rather than a lock: a Worker request can be cancelled at any await,
 * and a probe that never settles must not block the method.
 */
export class Circuit {
  readonly #now: () => number;
  /** Undefined while closed. In the past once cooled down. */
  #openUntil: number | undefined;
  #reason: CircuitReason = "rate_limited";
  #failuresInARow = 0;
  #defaultCooldownsInARow = 0;
  #currentProbe: symbol | undefined;

  constructor(now: () => number) {
    this.#now = now;
  }

  /** End of the current wait in epoch milliseconds, or undefined while closed. */
  get openUntil(): number | undefined {
    return this.#openUntil;
  }

  /** Milliseconds left in the current wait. */
  get remainingMs(): number {
    return this.#openUntil === undefined ? 0 : Math.max(0, this.#openUntil - this.#now());
  }

  /**
   * Ask to send a request.
   *
   * A caller that slept until `waitedOutUntil` is let through even when the clock is slightly
   * behind, because timers can fire a millisecond early.
   */
  admit(waitedOutUntil?: number): Admission {
    if (this.#openUntil === undefined) {
      return { kind: "send", settle: (outcome) => this.#settle(outcome) };
    }
    const waitMs = this.remainingMs;
    if (waitMs > 0 && this.#openUntil !== waitedOutUntil) {
      return { kind: "open", waitMs, reason: this.#reason };
    }
    const probe = Symbol("probe");
    this.#currentProbe = probe;
    this.#openUntil = this.#now() + PROBE_LEASE_MS;
    return { kind: "send", settle: (outcome) => this.#settle(outcome, probe) };
  }

  #settle(outcome: Outcome, probe?: symbol): void {
    const isCurrentProbe = probe !== undefined && probe === this.#currentProbe;
    if (this.#openUntil !== undefined && !isCurrentProbe) {
      // Sent before the circuit last changed, so it says nothing about now. Slack's wait still counts.
      if (outcome.kind === "rate_limited" && outcome.waitMs !== undefined) {
        this.#openUntil = Math.max(this.#openUntil, this.#now() + outcome.waitMs);
      }
      return;
    }

    this.#openUntil = undefined;
    switch (outcome.kind) {
      case "healthy":
        this.#failuresInARow = 0;
        this.#defaultCooldownsInARow = 0;
        return;
      case "rate_limited":
        this.#failuresInARow = 0;
        this.#open("rate_limited", outcome.waitMs);
        return;
      case "failed":
        this.#failuresInARow += 1;
        if (this.#failuresInARow >= FAILURES_TO_OPEN) this.#open("failing", outcome.waitMs);
    }
  }

  #open(reason: CircuitReason, waitMs: number | undefined): void {
    this.#reason = reason;
    this.#openUntil = this.#now() + (waitMs ?? this.#nextDefaultCooldownMs());
  }

  #nextDefaultCooldownMs(): number {
    const index = Math.min(this.#defaultCooldownsInARow, DEFAULT_COOLDOWNS_MS.length - 1);
    this.#defaultCooldownsInARow += 1;
    return DEFAULT_COOLDOWNS_MS[index] ?? DEFAULT_COOLDOWNS_MS[0];
  }
}
