import {seededRandom} from '../animation/seeded-random';
import {polylinePath, type PathData} from './path-data';

/** Spacing of points along a straight run; small enough to look like a smooth pencil line. */
const SAMPLE_STEP = 24;
/** One wobble anchor per this many px of outline: a shape's character only changes in steps this big. */
const ANCHOR_SPAN = 130;
/** How far past the start a pass runs before lifting the pen, as a fraction of the outline. */
const OVERSHOOT = 0.018;

interface Vec {
  x: number;
  y: number;
}

export interface SketchOptions {
  /** Max wobble per axis in px. 0 draws the ideal shape. */
  roughness: number;
  seed: number;
  /** Number of outline passes. */
  passes?: number;
}

/** Mix a few ints into one seed so every shape and every pass wobbles differently. */
function mixSeed(...values: number[]): number {
  let hash = 2166136261;
  for (const value of values) {
    hash = Math.imul(hash ^ (Math.round(value) | 0), 16777619);
  }
  return hash >>> 0;
}

/** Cosine-smooth, cyclic interpolation between anchors; `fraction` is 0..1 (and wraps). */
function cyclic(anchors: readonly Vec[], fraction: number): Vec {
  const count = anchors.length;
  const wrapped = ((fraction % 1) + 1) % 1;
  const position = wrapped * count;
  const index = Math.floor(position) % count;
  const next = (index + 1) % count;
  const local = position - Math.floor(position);
  const eased = (1 - Math.cos(local * Math.PI)) / 2;
  const a = anchors[index];
  const b = anchors[next];
  return {x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased};
}

function makeAnchors(count: number, amplitude: number, random: () => number): Vec[] {
  return Array.from({length: count}, () => ({
    x: (random() * 2 - 1) * amplitude,
    y: (random() * 2 - 1) * amplitude,
  }));
}

/** Points along a rounded rectangle centred on the origin, clockwise from the top-left corner's end. */
function roundedRectOutline(width: number, height: number, cornerRadius: number): Vec[] {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(cornerRadius, hw, hh));
  const points: Vec[] = [];
  const run = (from: Vec, to: Vec): void => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(length / SAMPLE_STEP));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      points.push({x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t});
    }
  };
  const arc = (cx: number, cy: number, start: number): void => {
    if (r === 0) {
      points.push({x: cx, y: cy});
      return;
    }
    const steps = Math.max(4, Math.ceil((r * Math.PI) / 2 / 8));
    for (let i = 0; i < steps; i += 1) {
      const angle = start + ((Math.PI / 2) * i) / steps;
      points.push({x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r});
    }
  };

  run({x: -hw + r, y: -hh}, {x: hw - r, y: -hh});
  arc(hw - r, -hh + r, -Math.PI / 2);
  run({x: hw, y: -hh + r}, {x: hw, y: hh - r});
  arc(hw - r, hh - r, 0);
  run({x: hw - r, y: hh}, {x: -hw + r, y: hh});
  arc(-hw + r, hh - r, Math.PI / 2);
  run({x: -hw, y: hh - r}, {x: -hw, y: -hh + r});
  arc(-hw + r, -hh + r, Math.PI);
  return points;
}

/** Cumulative distance of each point from the first one, plus the full closed length. */
function arcLengths(points: readonly Vec[]): {at: number[]; total: number} {
  const at: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    at.push(total);
    const next = points[(i + 1) % points.length];
    total += Math.hypot(next.x - points[i].x, next.y - points[i].y);
  }
  return {at, total};
}

/**
 * Hand-drawn outline of a rounded rectangle centred on the origin: one open path per pass,
 * each starting somewhere else and overshooting a little, like a pencil that did not quite close.
 *
 * The wobble is a smooth function of the position along the outline, so a box that animates its
 * size changes shape continuously; the pattern only re-rolls when the outline grows past a
 * 130 px boundary.
 *
 * @example
 * const [first, second] = sketchRect(400, 200, 20, {roughness: 2.2, seed: 7, passes: 2});
 */
export function sketchRect(width: number, height: number, cornerRadius: number, options: SketchOptions): PathData[] {
  const {roughness, seed, passes = 1} = options;
  const outline = roundedRectOutline(width, height, cornerRadius);
  const {at, total} = arcLengths(outline);
  const anchorCount = Math.max(6, Math.round(total / ANCHOR_SPAN));
  const result: PathData[] = [];

  for (let pass = 0; pass < passes; pass += 1) {
    const random = seededRandom(mixSeed(seed, pass, anchorCount));
    const amplitude = roughness * (pass === 0 ? 1 : 0.8);
    const anchors = makeAnchors(anchorCount, amplitude, random);
    const startFraction = pass === 0 ? 0 : 0.37 * pass + random() * 0.1;
    const startDistance = (startFraction % 1) * total;
    const startIndex = Math.max(
      0,
      at.findIndex(distance => distance >= startDistance),
    );
    const length = Math.ceil(outline.length * (1 + OVERSHOOT)) + 1;

    const points: Vec[] = [];
    for (let i = 0; i < length; i += 1) {
      const index = (startIndex + i) % outline.length;
      const base = outline[index];
      const offset = cyclic(anchors, at[index] / total);
      points.push({x: base.x + offset.x, y: base.y + offset.y});
    }
    result.push(polylinePath(points));
  }
  return result;
}

export interface HatchLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * 45 degree hatch strokes filling a width x height box centred on the origin. Lines are anchored
 * to the top-left corner and numbered from there, so growing the box only adds lines.
 *
 * @example
 * hatchLines(400, 200, 13, 7, 1.2);
 */
export function hatchLines(width: number, height: number, gap: number, seed: number, jitter: number): HatchLine[] {
  const inset = 5;
  const w = width - inset * 2;
  const h = height - inset * 2;
  if (w <= 0 || h <= 0 || gap <= 0) return [];
  const lines: HatchLine[] = [];
  // Local coordinates: origin top-left of the inset box. A line is x + y = c, running up and to the right.
  const step = gap * Math.SQRT2;
  const count = Math.floor((w + h) / step);
  for (let k = 1; k <= count; k += 1) {
    const c = k * step;
    const random = seededRandom(mixSeed(seed, k));
    const x1 = Math.min(c, w);
    const y1 = c - x1;
    const y2 = Math.min(c, h);
    const x2 = c - y2;
    // x1,y1 is where the line leaves the top / right edge, x2,y2 where it hits the left / bottom edge.
    const j = (): number => (random() * 2 - 1) * jitter;
    const ox = -width / 2 + inset;
    const oy = -height / 2 + inset;
    lines.push({x1: ox + x1 + j(), y1: oy + y1 + j(), x2: ox + x2 + j(), y2: oy + y2 + j()});
  }
  return lines;
}

/**
 * A wobbly stroke through the given points: each segment gets about one extra vertex per 100 px,
 * pushed sideways by up to `roughness`, and every pass is drawn with a slightly different wobble.
 *
 * @example
 * sketchPolyline([{x: 0, y: 0}, {x: 300, y: 0}], {roughness: 2.2, seed: 3, passes: 2});
 */
export function sketchPolyline(points: readonly Vec[], options: SketchOptions): PathData[] {
  const {roughness, seed, passes = 1} = options;
  const result: PathData[] = [];
  for (let pass = 0; pass < passes; pass += 1) {
    const random = seededRandom(mixSeed(seed, pass, points.length));
    const amplitude = roughness * (pass === 0 ? 1 : 0.8);
    const out: Vec[] = [];
    for (let s = 0; s < points.length - 1; s += 1) {
      const a = points[s];
      const b = points[s + 1];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = length === 0 ? 0 : -(b.y - a.y) / length;
      const ny = length === 0 ? 0 : (b.x - a.x) / length;
      const steps = Math.max(1, Math.round(length / 100));
      for (let i = 0; i < steps; i += 1) {
        const t = i / steps;
        const sideways = i === 0 ? random() * amplitude * 0.5 : (random() * 2 - 1) * amplitude;
        out.push({x: a.x + (b.x - a.x) * t + nx * sideways, y: a.y + (b.y - a.y) * t + ny * sideways});
      }
    }
    const last = points[points.length - 1];
    out.push({x: last.x + (random() * 2 - 1) * amplitude * 0.4, y: last.y + (random() * 2 - 1) * amplitude * 0.4});
    result.push(polylinePath(out));
  }
  return result;
}

/**
 * A circle drawn by hand around something: the pen overshoots the start by `overshoot` radians
 * and the radius drifts, so the ends do not meet.
 *
 * @example
 * handCircle(0, 0, 23, 5);
 */
export function handCircle(cx: number, cy: number, radius: number, seed: number, overshoot = 0.5): PathData {
  const random = seededRandom(mixSeed(seed, Math.round(radius)));
  const anchors = makeAnchors(6, radius * 0.05, random);
  const start = random() * Math.PI * 2;
  const sweep = Math.PI * 2 + overshoot;
  const steps = Math.max(16, Math.ceil((radius * sweep) / 6));
  const points: Vec[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const angle = start + sweep * t;
    const wobble = cyclic(anchors, t * (sweep / (Math.PI * 2)));
    const drift = radius * 0.06 * t;
    const r = radius + drift + wobble.x;
    points.push({x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r + wobble.y * 0.3});
  }
  return polylinePath(points);
}

/** Stroke widths of the two squiggle lines, thick then thin. */
export const SQUIGGLE_WIDTHS: readonly [number, number] = [6, 4];

/**
 * The marker "squiggle" under a word: a gentle wave (8 px amplitude, 60 px period) plus a second, shorter wave 22 px below.
 *
 * @example
 * const [first, second] = squiggleUnderline(-200, 200, 0, 3);
 */
export function squiggleUnderline(
  x1: number,
  x2: number,
  y: number,
  seed: number,
  amplitude = 8,
  wavelength = 60,
): [PathData, PathData] {
  const wave = (from: number, to: number, baseY: number, pass: number): PathData => {
    const random = seededRandom(mixSeed(seed, pass, Math.round(to - from)));
    const length = Math.max(0, to - from);
    const steps = Math.max(2, Math.ceil(length / (wavelength / 4)));
    const points: Vec[] = [];
    const phase = random() * Math.PI * 2;
    for (let i = 0; i <= steps; i += 1) {
      const x = from + (length * i) / steps;
      const a = amplitude * (0.85 + random() * 0.3);
      points.push({x, y: baseY + Math.sin(((x - from) / wavelength) * Math.PI * 2 + phase) * a});
    }
    return polylinePath(points);
  };
  const length = x2 - x1;
  return [wave(x1, x2, y, 0), wave(x1 + length * 0.05, x1 + length * 0.95, y + 22, 1)];
}

/**
 * Irregular quad for a marker highlight behind text; closed so it can be filled.
 *
 * @example
 * highlightBand(-100, -20, 200, 40, 1);
 */
export function highlightBand(x: number, y: number, width: number, height: number, seed: number): PathData {
  const random = seededRandom(mixSeed(seed, Math.round(width), Math.round(height)));
  const j = (amount: number): number => (random() * 2 - 1) * amount;
  const skew = height * 0.12;
  return polylinePath(
    [
      {x: x + j(3) + skew, y: y + j(2)},
      {x: x + width + j(4), y: y + j(2)},
      {x: x + width + j(4) - skew, y: y + height + j(2)},
      {x: x + j(3), y: y + height + j(2)},
    ],
    true,
  );
}

export interface TapeStrip {
  /** Closed outline with notched ends, centred on the origin before rotation. */
  path: PathData;
  /** Rotation in degrees, between -17 and 17. */
  rotation: number;
}

/**
 * A strip of masking tape (default 77x26 px) with zig-zag ends.
 *
 * @example
 * const tape = tapeStrip(3);
 */
export function tapeStrip(seed: number, width = 77, height = 26): TapeStrip {
  const random = seededRandom(mixSeed(seed, width, height));
  const hw = width / 2;
  const hh = height / 2;
  const teeth = 4;
  const points: Vec[] = [];
  for (let i = 0; i <= teeth; i += 1) {
    points.push({x: -hw + (i % 2 === 0 ? 0 : 3), y: -hh + (height * i) / teeth});
  }
  for (let i = teeth; i >= 0; i -= 1) {
    points.push({x: hw - (i % 2 === 0 ? 0 : 3), y: -hh + (height * i) / teeth});
  }
  // Order the outline: left edge top->bottom, right edge bottom->top.
  return {path: polylinePath(points, true), rotation: (random() * 2 - 1) * 17};
}
