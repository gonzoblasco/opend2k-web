/**
 * Fixed-timestep clock: the simulation advances in whole ticks of `tickMs`
 * (default 40 ms = 25 Hz), driven by integer millisecond deltas. No floats take
 * part in the tick advance, so the same dt sequence yields the same tick count
 * on every machine.
 *
 * Spiral-of-death guard: the accumulator is clamped to `maxAccumMs` (default
 * 1000 ms = one second of catch-up) so a long stall can never trigger thousands
 * of catch-up ticks. A single 1000 ms frame still yields the full 25 ticks.
 */
export class FixedClock {
  private acc = 0;

  constructor(
    public readonly tickMs = 40,
    private readonly maxAccumMs = 1000,
  ) {}

  /** Feed an elapsed-time delta (ms, integer) and get how many whole ticks to run. */
  advance(dtMs: number): number {
    const dt = Math.max(0, Math.floor(dtMs));
    this.acc += dt;
    if (this.acc > this.maxAccumMs) this.acc = this.maxAccumMs; // drop excess backlog
    let ticks = 0;
    while (this.acc >= this.tickMs) {
      this.acc -= this.tickMs;
      ticks++;
    }
    return ticks;
  }

  /** Leftover accumulated time (ms) not yet consumed by a tick. */
  get remainder(): number {
    return this.acc;
  }

  reset(): void {
    this.acc = 0;
  }
}
