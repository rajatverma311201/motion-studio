let counter = 0;

/**
 * Seed for the next sketched node: stable for a given theme seed and creation order, so a lesson
 * draws the same wobble on every render. `defineLesson` calls `resetSketchSeeds()` first.
 *
 * @example
 * const seed = nextSketchSeed(7);
 */
export function nextSketchSeed(baseSeed: number): number {
  counter += 1;
  return (Math.imul(baseSeed + 1, 2654435761) ^ Math.imul(counter, 40503)) >>> 0;
}

/** Restart the per-node counter; called once at the start of every lesson run. */
export function resetSketchSeeds(): void {
  counter = 0;
}
