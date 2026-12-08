import {seededRandom} from '../animation/seeded-random';

/** Integer lattice hash to 0..1; the same (seed, x, y) always gives the same value. */
function lattice(seed: number, x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * Smooth value noise in 0..1 at a point measured in lattice cells.
 *
 * @example
 * valueNoise(7, 1.5, 2.25);
 */
export function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const a = lattice(seed, x0, y0);
  const b = lattice(seed, x0 + 1, y0);
  const c = lattice(seed, x0, y0 + 1);
  const d = lattice(seed, x0 + 1, y0 + 1);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/**
 * A `width x height` field of fractal noise in 0..1. `fx` and `fy` are cycles per cell of the grid,
 * each octave doubles the frequency and halves the weight. Pure and deterministic.
 *
 * @example
 * const field = noiseField(480, 270, 0.0046 * 4, 0.0071 * 4, 5, 3);
 */
export function noiseField(
  width: number,
  height: number,
  fx: number,
  fy: number,
  octaves: number,
  seed: number,
): Float32Array {
  const field = new Float32Array(width * height);
  let weightSum = 0;
  for (let o = 0; o < octaves; o += 1) weightSum += 0.5 ** o;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 0;
      for (let o = 0; o < octaves; o += 1) {
        const scale = 2 ** o;
        value += valueNoise(seed + o * 101, x * fx * scale, y * fy * scale) * 0.5 ** o;
      }
      field[y * width + x] = value / weightSum;
    }
  }
  return field;
}

export interface Speck {
  x: number;
  y: number;
  /** Length of a paper fibre or radius of a chalk dot. */
  size: number;
  /** Direction in radians (fibres are mostly horizontal). */
  angle: number;
  alpha: number;
}

/**
 * Placement of the speckle layer: fibres for paper, dust for the chalk board. Data only, so it can
 * be tested without a canvas.
 *
 * @example
 * const specks = speckPlan('paper', 0.5, 1920, 1080, 7);
 */
export function speckPlan(
  kind: 'paper' | 'chalkboard',
  density: number,
  width: number,
  height: number,
  seed: number,
): Specks {
  const random = seededRandom(seed);
  const count = Math.round(density * (kind === 'paper' ? 5200 : 9000) * ((width * height) / (1920 * 1080)));
  const list: Speck[] = [];
  for (let i = 0; i < count; i += 1) {
    const big = kind === 'chalkboard' && i % 150 === 0;
    list.push({
      x: random() * width,
      y: random() * height,
      size: kind === 'paper' ? 5 + random() * 12 : big ? 1.4 + random() * 0.8 : 0.5 + random() * 0.6,
      angle: kind === 'paper' ? (random() - 0.5) * 0.7 : 0,
      alpha: kind === 'paper' ? 0.04 + random() * 0.08 : 0.05 + random() * 0.09,
    });
  }
  return list;
}

export type Specks = Speck[];
