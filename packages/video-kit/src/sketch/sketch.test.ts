import {describe, expect, it} from 'vitest';
import {drawPath, pathPoints, toSvgPath, type PathSink} from './path-data';
import {
  handCircle,
  hatchLines,
  highlightBand,
  sketchPolyline,
  sketchRect,
  squiggleUnderline,
  tapeStrip,
} from './sketch-geometry';

/** Distance from a point to the outline of a rounded rectangle centred on the origin. */
function distanceToRoundedRect(x: number, y: number, w: number, h: number, r: number): number {
  const qx = Math.abs(x) - (w / 2 - r);
  const qy = Math.abs(y) - (h / 2 - r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return Math.abs(outside + inside - r);
}

describe('sketchRect', () => {
  it('is deterministic for the same input', () => {
    const a = sketchRect(400, 200, 20, {roughness: 2.2, seed: 7, passes: 2});
    const b = sketchRect(400, 200, 20, {roughness: 2.2, seed: 7, passes: 2});
    expect(a).toEqual(b);
  });

  it('draws different wobble for different seeds and passes', () => {
    const a = sketchRect(400, 200, 20, {roughness: 2.2, seed: 7, passes: 2});
    const b = sketchRect(400, 200, 20, {roughness: 2.2, seed: 8, passes: 2});
    expect(a[0]).not.toEqual(b[0]);
    expect(a[0]).not.toEqual(a[1]);
    expect(a).toHaveLength(2);
  });

  it('stays within the roughness bound of the ideal outline', () => {
    const roughness = 2.5;
    const passes = sketchRect(420, 180, 24, {roughness, seed: 11, passes: 2});
    for (const path of passes) {
      for (const point of pathPoints(path)) {
        expect(distanceToRoundedRect(point.x, point.y, 420, 180, 24)).toBeLessThanOrEqual(
          roughness * Math.SQRT2 + 1e-6,
        );
      }
    }
  });

  it('with roughness 0 lies exactly on the rounded rectangle', () => {
    const [path] = sketchRect(300, 140, 20, {roughness: 0, seed: 3});
    for (const point of pathPoints(path)) {
      expect(distanceToRoundedRect(point.x, point.y, 300, 140, 20)).toBeLessThan(1e-6);
    }
  });

  it('clamps a pill radius to half the height', () => {
    const [path] = sketchRect(300, 80, 999, {roughness: 0, seed: 3});
    for (const point of pathPoints(path)) {
      expect(distanceToRoundedRect(point.x, point.y, 300, 80, 40)).toBeLessThan(1e-6);
    }
  });

  it('changes continuously while a size animates', () => {
    const distanceToPolyline = (p: {x: number; y: number}, poly: {x: number; y: number}[]): number => {
      let best = Infinity;
      for (let i = 0; i < poly.length - 1; i += 1) {
        const a = poly[i];
        const b = poly[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSquared = dx * dx + dy * dy;
        const t =
          lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
        best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
      }
      return best;
    };
    // Inside one 130 px anchor span the outline moves by about a pixel per pixel of growth.
    for (const width of [400, 430, 460, 500]) {
      const a = pathPoints(sketchRect(width, 200, 20, {roughness: 2.2, seed: 7})[0]);
      const b = pathPoints(sketchRect(width + 1, 200, 20, {roughness: 2.2, seed: 7})[0]);
      for (const point of b) expect(distanceToPolyline(point, a)).toBeLessThan(3);
      for (const point of a) expect(distanceToPolyline(point, b)).toBeLessThan(3);
    }
  });

  it('overshoots: the pass does not end exactly where it started', () => {
    const [path] = sketchRect(300, 140, 20, {roughness: 0, seed: 3});
    const points = pathPoints(path);
    expect(points.length).toBeGreaterThan(10);
    const first = points[0];
    const last = points[points.length - 1];
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeGreaterThan(1);
  });
});

describe('hatchLines', () => {
  it('is deterministic and stays inside the box', () => {
    const a = hatchLines(300, 120, 13, 7, 1.2);
    expect(a).toEqual(hatchLines(300, 120, 13, 7, 1.2));
    expect(a.length).toBeGreaterThan(10);
    for (const line of a) {
      for (const [x, y] of [
        [line.x1, line.y1],
        [line.x2, line.y2],
      ]) {
        expect(Math.abs(x)).toBeLessThanOrEqual(150 + 1.2);
        expect(Math.abs(y)).toBeLessThanOrEqual(60 + 1.2);
      }
    }
  });

  it('only adds lines when the box grows (anchored top-left)', () => {
    const small = hatchLines(300, 120, 13, 7, 0);
    const large = hatchLines(340, 120, 13, 7, 0);
    expect(large.length).toBeGreaterThanOrEqual(small.length);
    // Same top-left corner: shift the larger box's centre by +20 px to compare in the same frame.
    const shifted = large.slice(0, small.length).map(l => ({x1: l.x1 - 20, y1: l.y1}));
    expect(shifted[0].y1).toBeCloseTo(small[0].y1, 6);
  });

  it('returns nothing for a box smaller than the inset', () => {
    expect(hatchLines(8, 8, 13, 1, 1)).toEqual([]);
  });
});

describe('sketchPolyline', () => {
  it('keeps the ends near the requested points and is deterministic', () => {
    const points = [
      {x: 0, y: 0},
      {x: 400, y: 0},
    ];
    const [a] = sketchPolyline(points, {roughness: 2.2, seed: 3});
    expect(a).toEqual(sketchPolyline(points, {roughness: 2.2, seed: 3})[0]);
    const pts = pathPoints(a);
    expect(Math.hypot(pts[0].x, pts[0].y)).toBeLessThan(3);
    expect(Math.hypot(pts[pts.length - 1].x - 400, pts[pts.length - 1].y)).toBeLessThan(3);
    for (const point of pts) expect(Math.abs(point.y)).toBeLessThanOrEqual(2.2 + 1e-6);
  });

  it('adds vertices on long segments', () => {
    const [path] = sketchPolyline(
      [
        {x: 0, y: 0},
        {x: 600, y: 0},
      ],
      {roughness: 1, seed: 1},
    );
    expect(pathPoints(path).length).toBeGreaterThanOrEqual(6);
  });
});

describe('handCircle', () => {
  it('overshoots its start and stays near the radius', () => {
    const points = pathPoints(handCircle(0, 0, 23, 5));
    const first = points[0];
    const last = points[points.length - 1];
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeGreaterThan(1);
    for (const point of points) expect(Math.hypot(point.x, point.y)).toBeGreaterThan(23 * 0.8);
    for (const point of points) expect(Math.hypot(point.x, point.y)).toBeLessThan(23 * 1.25);
  });
});

describe('squiggleUnderline', () => {
  it('draws two waves, the second shorter and lower', () => {
    const [first, second] = squiggleUnderline(0, 200, 0, 3);
    const a = pathPoints(first);
    const b = pathPoints(second);
    expect(a[0].x).toBe(0);
    expect(a[a.length - 1].x).toBeCloseTo(200, 6);
    expect(b[b.length - 1].x - b[0].x).toBeCloseTo(180, 6);
    const mean = (pts: {y: number}[]): number => pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
    expect(mean(b) - mean(a)).toBeGreaterThan(10);
    for (const point of a) expect(Math.abs(point.y)).toBeLessThanOrEqual(8 * 1.15 + 1e-6);
  });
});

describe('highlightBand and tapeStrip', () => {
  it('highlightBand is a closed four corner shape', () => {
    const path = highlightBand(0, 0, 200, 40, 2);
    expect(path[path.length - 1].type).toBe('Z');
    expect(pathPoints(path)).toHaveLength(4);
  });

  it('tapeStrip rotates within +-17 degrees and is deterministic', () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const tape = tapeStrip(seed);
      expect(Math.abs(tape.rotation)).toBeLessThanOrEqual(17);
      expect(tape).toEqual(tapeStrip(seed));
    }
  });
});

describe('path converters', () => {
  const path = [
    {type: 'M', x: 0, y: 0},
    {type: 'L', x: 10, y: 5.126},
    {type: 'Q', cx: 5, cy: 5, x: 1, y: 2},
    {type: 'Z'},
  ] as const;

  it('writes an SVG path', () => {
    expect(toSvgPath(path)).toBe('M0 0L10 5.13Q5 5 1 2Z');
  });

  it('replays onto a canvas-like sink with an offset', () => {
    const calls: string[] = [];
    const sink: PathSink = {
      beginPath: () => calls.push('begin'),
      moveTo: (x, y) => calls.push(`M${x},${y}`),
      lineTo: (x, y) => calls.push(`L${x},${y}`),
      quadraticCurveTo: (cx, cy, x, y) => calls.push(`Q${cx},${cy},${x},${y}`),
      closePath: () => calls.push('close'),
    };
    drawPath(sink, path, 100, 50);
    expect(calls).toEqual(['begin', 'M100,50', 'L110,55.126', 'Q105,55,101,52', 'close']);
  });
});
