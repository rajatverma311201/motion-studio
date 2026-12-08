import {Line, type LineProps} from '@motion-canvas/2d';
import {Vector2} from '@motion-canvas/core';
import {getPolylineProfile} from '@motion-canvas/2d/lib/curves/getPolylineProfile';
import {getTheme} from '../themes/active-theme';
import {pathPoints} from './path-data';
import {sketchPolyline} from './sketch-geometry';
import {nextSketchSeed} from './sketch-seed';

/** Arm length of an open "V" head relative to `arrowSize` (24 px default gives about 23 px arms). */
const HEAD_ARM = 0.96;
/** Half-angle of the V, about 29 degrees. */
const HEAD_ANGLE = 0.5;

export interface SketchLineProps extends LineProps {
  /** Wobble seed; default derived from the theme seed and creation order. */
  seed?: number;
}

/**
 * A `Line` that a sketch theme draws by hand: a wobbly path, a second faint pass, round caps and an
 * open "V" arrow head. With no `sketch` on the active theme it is exactly a `Line` (the filled
 * triangle arrows of Motion Canvas stay as they were).
 *
 * `start`, `end`, `lineDash` and `points` animate as on `Line`: the wobble is applied to the points
 * before Motion Canvas measures and trims the path.
 *
 * @example
 * <SketchLine points={[[0, 0], [300, 0]]} stroke={colors.cyan} lineWidth={4} endArrow />
 */
export class SketchLine extends Line {
  private readonly sketched: boolean;
  private readonly seed: number;
  private readonly heads: {start: boolean; end: boolean};

  public constructor(props?: SketchLineProps) {
    const sketch = getTheme().shape.sketch;
    if (sketch) {
      const {startArrow, endArrow, ...rest} = props ?? {};
      super({lineCap: 'round', lineJoin: 'round', ...rest});
      this.sketched = true;
      this.heads = {start: startArrow === true, end: endArrow === true};
      this.seed = props?.seed ?? nextSketchSeed(sketch.seed);
    } else {
      super(props);
      this.sketched = false;
      this.heads = {start: false, end: false};
      this.seed = 0;
    }
  }

  public override profile() {
    const sketch = getTheme().shape.sketch;
    if (!this.sketched || !sketch) return super.profile();
    const points = this.parsedPoints().map(point => ({x: point.x, y: point.y}));
    if (points.length < 2) return super.profile();
    const [wobbly] = sketchPolyline(points, {roughness: sketch.roughness * 0.6, seed: this.seed, passes: 1});
    const vectors = pathPoints(wobbly).map(point => new Vector2(point.x, point.y));
    return getPolylineProfile(vectors, this.radius(), this.closed());
  }

  protected override drawShape(context: CanvasRenderingContext2D): void {
    const sketch = getTheme().shape.sketch;
    if (!this.sketched || !sketch) {
      super.drawShape(context);
      return;
    }
    super.drawShape(context);

    const width = this.lineWidth();
    if (width <= 0 || this.stroke() === null) return;

    // Second, fainter pass with a tiny offset: the pen going over the line again. Dotted lines skip it.
    if (this.lineDash().length === 0 && sketch.passes === 2) {
      context.save();
      this.applyStyle(context);
      context.translate(1.3, -1.1);
      context.globalAlpha *= 0.5;
      context.lineWidth = width * 0.7;
      context.stroke(this.getPath());
      context.restore();
    }

    if (this.heads.start || this.heads.end) {
      const {startPoint, startTangent, endPoint, endTangent, arrowSize} = this.curveDrawingInfo();
      const arm = arrowSize * HEAD_ARM;
      context.save();
      this.applyStyle(context);
      context.setLineDash([]);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      const head = (tip: {x: number; y: number}, tangent: {x: number; y: number}): void => {
        const angle = Math.atan2(tangent.y, tangent.x);
        context.beginPath();
        context.moveTo(
          tip.x + Math.cos(angle + Math.PI - HEAD_ANGLE) * arm,
          tip.y + Math.sin(angle + Math.PI - HEAD_ANGLE) * arm,
        );
        context.lineTo(tip.x, tip.y);
        context.lineTo(
          tip.x + Math.cos(angle + Math.PI + HEAD_ANGLE) * arm,
          tip.y + Math.sin(angle + Math.PI + HEAD_ANGLE) * arm,
        );
        context.stroke();
      };
      if (this.heads.end) head(endPoint, endTangent.flipped);
      if (this.heads.start) head(startPoint, startTangent);
      context.restore();
    }
  }
}

/**
 * Function form of `SketchLine`, for call sites that build nodes without JSX.
 *
 * @example
 * view.add(sketchLine({points: [[0, 0], [200, 0]], stroke: colors.pink, lineWidth: 4}));
 */
export function sketchLine(props: SketchLineProps): SketchLine {
  return new SketchLine(props);
}
