/**
 * MSVC C-runtime rand() reimplementation, matching OpenD2K src/game/random.hpp.
 * Game logic must draw numbers in exactly the original order; this generator is
 * the only source of randomness in the simulation (never the platform RNG).
 *
 *   seed  = seed * 0x343FD + 0x269EC3   (mod 2^32)
 *   value = (seed >> 16) & 0x7FFF
 */
export class Random {
  private seed: number;

  constructor(seed = 1) {
    this.seed = seed >>> 0;
  }

  reseed(seed: number): void {
    this.seed = seed >>> 0;
  }

  currentSeed(): number {
    return this.seed >>> 0;
  }

  /** 0..0x7FFF, identical to MSVC rand(). */
  next(): number {
    this.seed = (Math.imul(this.seed, 0x343fd) + 0x269ec3) >>> 0;
    return (this.seed >>> 16) & 0x7fff;
  }
}
