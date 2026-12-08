import {Rect, initial, signal, type RectProps} from '@motion-canvas/2d';
import {Color, type SignalValue, type SimpleSignal} from '@motion-canvas/core';
import {getTheme} from '../themes/active-theme';
import {drawPath, type PathData} from './path-data';
import {hatchLines, sketchRect} from './sketch-geometry';
import {nextSketchSeed} from './sketch-seed';

export interface BoxProps extends RectProps {
  /** Wobble seed. Default: derived from the theme seed and the creation order of the node. */
  seed?: SignalValue<number>;
  /** Draw the outline as a dashed line (group frames). Uses the theme's dash pattern. */
  dashed?: SignalValue<boolean>;
  /** Set false to skip the hatch lines (code panels, where they would cross the code). */
  hatch?: SignalValue<boolean>;
}

/**
 * A drop-in `Rect` that a sketch theme draws by hand: wobbly closed fill, thin hatch lines clipped
 * to it and `passes` open wobbly outline strokes. Without `sketch` on the active theme it is
 * exactly a `Rect`. Layout and hit boxes stay on the ideal rectangle, so Flexbox children never move.
 *
 * The outline colour is the node's own `stroke`, which `boxStyle(accent)` sets to the accent for
 * themes with `strokeFrom: 'accent'`; the hatch uses the same colour.
 *
 * @example
 * <Box width={300} height={120} radius={radius(20)} fill={tintedSurface(colors.cyan)} {...boxStyle(colors.cyan)} />
 */
export class Box extends Rect {
  @initial(0)
  @signal()
  declare public readonly seed: SimpleSignal<number, this>;

  @initial(false)
  @signal()
  declare public readonly dashed: SimpleSignal<boolean, this>;

  @initial(true)
  @signal()
  declare public readonly hatch: SimpleSignal<boolean, this>;

  private cacheKey = '';
  private cachePaths: PathData[] = [];
  private readonly autoSeed: number;

  public constructor(props?: BoxProps) {
    super(props);
    const sketch = getTheme().shape.sketch;
    this.autoSeed = nextSketchSeed(sketch?.seed ?? 0);
  }

  protected override getCacheBBox() {
    const sketch = getTheme().shape.sketch;
    const base = super.getCacheBBox();
    return sketch ? base.expand(sketch.roughness * 2 + 4) : base;
  }

  protected override drawShape(context: CanvasRenderingContext2D): void {
    const sketch = getTheme().shape.sketch;
    if (!sketch) {
      super.drawShape(context);
      return;
    }

    const size = this.size();
    const width = size.x;
    const height = size.y;
    if (width <= 0 || height <= 0) return;

    const seed = this.seed() || this.autoSeed;
    const cornerRadius = this.radius().top;
    const key = [width, height, cornerRadius, seed, sketch.roughness, sketch.passes].join('|');
    if (key !== this.cacheKey) {
      this.cachePaths = sketchRect(width, height, cornerRadius, {
        roughness: sketch.roughness,
        seed,
        passes: sketch.passes,
      });
      this.cacheKey = key;
    }
    const paths = this.cachePaths;
    if (paths.length === 0) return;

    const lineWidth = this.lineWidth();
    const hasStroke = lineWidth > 0 && this.stroke() !== null;
    const hasFill = this.fill() !== null;
    const dashed = this.dashed();

    context.save();
    this.applyStyle(context);
    context.setLineDash([]);

    if (hasFill) {
      drawPath(context, paths[0]);
      context.fill();
    }

    // Hatch needs something to sit on: a transparent fill (stamps, frames) gets none.
    const fill = this.fill();
    const transparent = typeof fill === 'string' || fill instanceof Color ? new Color(fill).alpha() === 0 : false;
    const wantsHatch = (sketch.fill === 'hatch' || sketch.fill === 'both') && !transparent;
    if (wantsHatch && hasStroke && !dashed && this.hatch()) {
      context.save();
      drawPath(context, paths[0]);
      context.clip();
      context.globalAlpha *= sketch.hatchAlpha;
      context.lineWidth = 1.9;
      context.lineCap = 'round';
      context.beginPath();
      for (const line of hatchLines(width, height, sketch.hatchGap, seed, 1.2)) {
        context.moveTo(line.x1, line.y1);
        context.lineTo(line.x2, line.y2);
      }
      context.stroke();
      context.restore();
    }

    if (hasStroke) {
      context.lineCap = 'round';
      context.lineJoin = 'round';
      const dash = this.lineDash();
      context.setLineDash(dashed && dash.length === 0 ? [...sketch.dashed] : dash);
      paths.forEach((path, index) => {
        context.save();
        if (index > 0) {
          context.globalAlpha *= 0.55;
          context.lineWidth = lineWidth * 0.7;
        }
        drawPath(context, path);
        context.stroke();
        context.restore();
      });
    }

    context.restore();
  }
}
