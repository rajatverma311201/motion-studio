import {Node, type NodeProps} from '@motion-canvas/2d';
import {BBox} from '@motion-canvas/core';
import {colors} from '../theme';
import {getTheme} from '../themes/active-theme';
import {drawPath, pathPoints, type PathData} from './path-data';
import {
  SQUIGGLE_WIDTHS,
  handCircle as handCirclePath,
  highlightBand,
  squiggleUnderline,
  tapeStrip,
} from './sketch-geometry';

export interface DoodleProps extends NodeProps {
  /** Strokes or shapes to draw, in the node's local coordinates. */
  paths: PathData[];
  stroke?: string | null;
  fill?: string | null;
  /** One width per path; the last one repeats. */
  widths?: number[];
  /** Opacity of each path; the last one repeats. */
  alphas?: number[];
}

/**
 * Draws pre-computed doodle paths. Static: the geometry is fixed at creation, so it never wobbles
 * between frames.
 *
 * @example
 * view.add(squiggle(-200, 200, 0, colors.pink));
 */
export class Doodle extends Node {
  private readonly paths: PathData[];
  private readonly strokeColor: string | null;
  private readonly fillColor: string | null;
  private readonly widths: number[];
  private readonly alphas: number[];

  public constructor(props: DoodleProps) {
    const {paths, stroke = null, fill = null, widths = [4], alphas = [1], ...rest} = props;
    super(rest);
    this.paths = paths;
    this.strokeColor = stroke;
    this.fillColor = fill;
    this.widths = widths;
    this.alphas = alphas;
  }

  protected override getCacheBBox(): BBox {
    const points = this.paths.flatMap(path => pathPoints(path));
    if (points.length === 0) return new BBox();
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return new BBox(minX, minY, Math.max(...xs) - minX, Math.max(...ys) - minY).expand(12);
  }

  protected override draw(context: CanvasRenderingContext2D): void {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    this.paths.forEach((path, index) => {
      context.save();
      context.globalAlpha *= this.alphas[Math.min(index, this.alphas.length - 1)];
      drawPath(context, path);
      if (this.fillColor) {
        context.fillStyle = this.fillColor;
        context.fill();
      }
      if (this.strokeColor) {
        context.strokeStyle = this.strokeColor;
        context.lineWidth = this.widths[Math.min(index, this.widths.length - 1)];
        context.stroke();
      }
      context.restore();
    });
    context.restore();
    this.drawChildren(context);
  }
}

/** Seed for a doodle: the theme seed mixed with the position, so equal doodles at different places differ. */
function doodleSeed(x: number, y: number): number {
  return ((getTheme().shape.sketch?.seed ?? 1) * 7919 + Math.round(x) * 31 + Math.round(y) * 17) >>> 0;
}

/**
 * Double squiggle underline from `x1` to `x2` at height `y`, in the brand colour by default.
 *
 * @example
 * view.add(squiggle(-300, 300, 90));
 */
export function squiggle(
  x1: number,
  x2: number,
  y: number,
  color: string = colors.brand,
  options: {amplitude?: number; wavelength?: number; widths?: [number, number]; strokes?: 1 | 2} = {},
): Doodle {
  const {amplitude, wavelength, widths = [...SQUIGGLE_WIDTHS] as [number, number], strokes = 2} = options;
  const paths = squiggleUnderline(x1, x2, y, doodleSeed(x1 + x2, y), amplitude, wavelength).slice(0, strokes);
  return new Doodle({paths, stroke: color, widths});
}

/**
 * A hand-drawn ring, for example around a number.
 *
 * @example
 * view.add(handCircleNode(-120, -40, 23, colors.pink));
 */
export function handCircleNode(x: number, y: number, radius: number, color: string = colors.brand): Doodle {
  return new Doodle({paths: [handCirclePath(0, 0, radius, doodleSeed(x, y))], stroke: color, widths: [3.4], x, y});
}

/**
 * Marker swipe behind a word (needs `sketch.highlight` in the theme; otherwise an empty node).
 *
 * @example
 * view.add(highlightNode(0, 0, 220, 54));
 */
export function highlightNode(x: number, y: number, width: number, height: number): Doodle {
  const sketch = getTheme().shape.sketch;
  if (!sketch?.highlight) return new Doodle({paths: []});
  const path = highlightBand(-width / 2, -height / 2, width, height, doodleSeed(x, y));
  return new Doodle({paths: [path], fill: sketch.highlight, alphas: [sketch.highlightAlpha], x, y});
}

/**
 * A strip of masking tape, for the corners of a note.
 *
 * @example
 * view.add(tapeNode(-60, -40, colors.pink));
 */
export function tapeNode(x: number, y: number, color: string = colors.pink): Doodle {
  const tape = tapeStrip(doodleSeed(x, y));
  return new Doodle({paths: [tape.path], fill: color, alphas: [0.55], x, y, rotation: tape.rotation});
}
