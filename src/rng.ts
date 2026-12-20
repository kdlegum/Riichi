// A seeded random number generator.
//
// Math.random() gives different numbers every run, so a game could never be
// replayed. A seeded generator gives the SAME sequence of numbers every time
// you start it with the same seed. Same seed => same shuffle => same game.
// That's what will let us replay and review games later.
//
// This is "mulberry32", a small, well-known generator. The magic numbers and
// bit operations just scramble the bits well; you don't need to understand them.

/** A function that returns a new random number in [0, 1) each time you call it. */
export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0; // force the seed into a 32-bit whole number
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
