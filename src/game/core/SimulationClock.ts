/**
 * Deterministic seeded PRNG (Mulberry32) so gameplay simulations and tests
 * produce reproducible sequences across runs.
 */
export class SeededRandom {
  private readonly initialSeed: number;
  private state: number;

  constructor(seed = 2081) {
    this.initialSeed = seed >>> 0;
    this.state = this.initialSeed;
  }

  public getSeed(): number {
    return this.initialSeed;
  }

  public reset(newSeed?: number): void {
    this.state = (newSeed === undefined ? this.initialSeed : newSeed) >>> 0;
  }

  /** Returns a deterministic float in [0, 1). */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a deterministic float in [min, max). */
  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns a deterministic integer in [min, maxInclusive]. */
  public int(min: number, maxInclusive: number): number {
    if (maxInclusive <= min) return min;
    return min + Math.floor(this.next() * (maxInclusive - min + 1));
  }

  /** Picks one item deterministically from a non-empty array. */
  public pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty list');
    }
    return items[Math.floor(this.next() * items.length)];
  }
}

export interface SimulationClockOptions {
  seed?: number;
  fixedStepSeconds?: number;
  maxDeltaSeconds?: number;
  timeScale?: number;
}

/**
 * Centralized simulation clock providing clamped fixed-step and variable-step
 * advancement, pause/resume, time scaling, and deterministic RNG.
 */
export class SimulationClock {
  public readonly rng: SeededRandom;
  public readonly fixedStepSeconds: number;
  public readonly maxDeltaSeconds: number;

  private elapsedSeconds = 0;
  private accumulator = 0;
  private totalFixedSteps = 0;
  private paused = false;
  private timeScale: number;

  constructor(options: SimulationClockOptions = {}) {
    this.rng = new SeededRandom(options.seed ?? 2081);
    this.fixedStepSeconds = Math.max(1 / 240, options.fixedStepSeconds ?? 1 / 60);
    this.maxDeltaSeconds = Math.max(
      this.fixedStepSeconds,
      options.maxDeltaSeconds ?? 0.05
    );
    this.timeScale = Math.max(0, options.timeScale ?? 1);
  }

  public getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  public getTotalFixedSteps(): number {
    return this.totalFixedSteps;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public pause(): void {
    this.paused = true;
  }

  public resume(): void {
    this.paused = false;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public getTimeScale(): number {
    return this.timeScale;
  }

  public setTimeScale(scale: number): void {
    this.timeScale = Math.max(0, scale);
  }

  public random(): number {
    return this.rng.next();
  }

  /**
   * Advances simulation time in fixed steps, invoking `onStep(fixedStepSeconds)`
   * for each accumulated step. Returns the number of fixed steps executed.
   */
  public advanceFixed(rawDt: number, onStep: (dt: number) => void): number {
    if (this.paused || this.timeScale <= 0) return 0;
    const clamped = Math.min(Math.max(rawDt, 0), this.maxDeltaSeconds);
    const scaled = clamped * this.timeScale;
    this.accumulator += scaled;

    let steps = 0;
    const maxStepsPerFrame = 8;
    while (this.accumulator + 1e-9 >= this.fixedStepSeconds && steps < maxStepsPerFrame) {
      this.accumulator -= this.fixedStepSeconds;
      if (this.accumulator < 0) this.accumulator = 0;
      this.elapsedSeconds += this.fixedStepSeconds;
      this.totalFixedSteps += 1;
      onStep(this.fixedStepSeconds);
      steps += 1;
    }
    return steps;
  }

  /**
   * Returns a clamped, time-scaled variable delta (0 while paused) and advances
   * `elapsedSeconds`. Preserves exact frame feel when integrating legacy loops.
   */
  public consumeDelta(rawDt: number): number {
    if (this.paused || this.timeScale <= 0) return 0;
    const clamped = Math.min(Math.max(rawDt, 0), this.maxDeltaSeconds);
    const scaled = clamped * this.timeScale;
    this.elapsedSeconds += scaled;
    return scaled;
  }

  public reset(seed?: number): void {
    this.elapsedSeconds = 0;
    this.accumulator = 0;
    this.totalFixedSteps = 0;
    this.paused = false;
    this.rng.reset(seed);
  }
}
