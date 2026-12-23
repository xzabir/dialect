// Seeded randomness.
//
// A seed is a name for a particular arrangement of choices, so it has to
// replay exactly: same seed, same sequence, on every machine. mulberry32
// is small, fast, and good enough for layout decisions (it is not, and
// does not need to be, cryptographic).

export type Seed = string | number;

/** A function yielding numbers in [0, 1). */
export type RandomFn = () => number;

/** Anything the helpers below accept as a random source. */
export type RngLike = RandomFn | { next: RandomFn };

/**
 * Hash a seed to a uint32. Strings go through FNV-1a with a final
 * avalanche so that neighbouring names ("zurich-1", "zurich-2") land far
 * apart; numbers are mixed the same way so 1 and 2 do not produce
 * near-identical opening rolls.
 */
export function hashSeed(seed: Seed = 'dialect'): number {
  const text = String(seed ?? 'dialect');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Murmur-style finalizer: spread low-bit differences across all bits.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 2246822519);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 3266489917);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** Deterministic PRNG (mulberry32). Returns a function yielding [0, 1). */
export function mulberry32(seed: Seed = 'dialect'): RandomFn {
  let state = hashSeed(seed) || 1;
  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Alias kept for readability at call sites that think in seeds. */
export const seededRandom = mulberry32;

function asFn(rng: RngLike): RandomFn {
  return typeof rng === 'function' ? rng : rng.next;
}

/** Float in [min, max). */
export function range(rng: RngLike, min: number, max: number): number {
  return min + asFn(rng)() * (max - min);
}

/** Integer in [min, max], both ends inclusive. */
export function intRange(rng: RngLike, min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) return lo;
  return lo + Math.floor(asFn(rng)() * (hi - lo + 1));
}

/** One element of a non-empty list. */
export function pick<T>(rng: RngLike, list: readonly T[]): T {
  if (!list.length) throw new RangeError('pick() needs a non-empty list');
  return list[Math.floor(asFn(rng)() * list.length) % list.length];
}

/** True with probability p (clamped to [0, 1]). */
export function chance(rng: RngLike, p: number): boolean {
  return asFn(rng)() < Math.min(1, Math.max(0, p));
}

/**
 * Pick a key from a weight map, e.g. { left: 0.67, center: 0.17 }.
 * Weights need not sum to 1; zero/negative entries are never chosen.
 * Returns `fallback` when no entry carries weight.
 */
export function weightedPick<K extends string>(
  rng: RngLike,
  weights: Partial<Record<K, number>>,
  fallback: K,
): K {
  const entries = (Object.entries(weights) as [K, number][]).filter(
    ([, weight]) => Number.isFinite(weight) && weight > 0,
  );
  if (!entries.length) return fallback;
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = asFn(rng)() * total;
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
}

/** Fisher–Yates shuffle into a new array; the input is not mutated. */
export function shuffle<T>(rng: RngLike, list: readonly T[]): T[] {
  const out = [...list];
  const next = asFn(rng);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Rng {
  /** Next float in [0, 1). */
  next: RandomFn;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  pick<T>(list: readonly T[]): T;
  chance(p: number): boolean;
  weighted<K extends string>(weights: Partial<Record<K, number>>, fallback: K): K;
  shuffle<T>(list: readonly T[]): T[];
  /**
   * A child stream named by `label`. Forking keeps one decision's rolls
   * from shifting every later decision when a composition gains a block:
   * fork('title') replays the same way regardless of what fork('body')
   * consumed.
   */
  fork(label: Seed): Rng;
}

/** An object-shaped rng for call sites that prefer methods to threading. */
export function createRng(seed: Seed = 'dialect'): Rng {
  const next = mulberry32(seed);
  return {
    next,
    range: (min, max) => range(next, min, max),
    int: (min, max) => intRange(next, min, max),
    pick: (list) => pick(next, list),
    chance: (p) => chance(next, p),
    weighted: (weights, fallback) => weightedPick(next, weights, fallback),
    shuffle: (list) => shuffle(next, list),
    fork: (label) => createRng(`${String(seed)}:${String(label)}`),
  };
}
