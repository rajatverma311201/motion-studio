/** One drawing command. Coordinates are px, relative to the shape's own origin. */
export type PathCommand =
  | {readonly type: 'M'; readonly x: number; readonly y: number}
  | {readonly type: 'L'; readonly x: number; readonly y: number}
  | {readonly type: 'Q'; readonly cx: number; readonly cy: number; readonly x: number; readonly y: number}
  | {readonly type: 'Z'};

/** A single stroke or outline as plain data, so geometry stays testable without a canvas. */
export type PathData = readonly PathCommand[];

/** The minimal canvas surface `drawPath` needs; Motion Canvas passes a CanvasRenderingContext2D. */
export interface PathSink {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  closePath(): void;
}

const num = (value: number): string => String(Math.round(value * 100) / 100);

/**
 * SVG `d` attribute for a path.
 *
 * @example
 * toSvgPath([{type: 'M', x: 0, y: 0}, {type: 'L', x: 10, y: 5}]); // 'M0 0L10 5'
 */
export function toSvgPath(path: PathData): string {
  return path
    .map(command => {
      switch (command.type) {
        case 'M':
          return `M${num(command.x)} ${num(command.y)}`;
        case 'L':
          return `L${num(command.x)} ${num(command.y)}`;
        case 'Q':
          return `Q${num(command.cx)} ${num(command.cy)} ${num(command.x)} ${num(command.y)}`;
        case 'Z':
          return 'Z';
      }
    })
    .join('');
}

/**
 * Replay a path onto a canvas context (starts with `beginPath`).
 *
 * @example
 * drawPath(context, path);
 * context.stroke();
 */
export function drawPath(sink: PathSink, path: PathData, offsetX = 0, offsetY = 0): void {
  sink.beginPath();
  for (const command of path) {
    switch (command.type) {
      case 'M':
        sink.moveTo(command.x + offsetX, command.y + offsetY);
        break;
      case 'L':
        sink.lineTo(command.x + offsetX, command.y + offsetY);
        break;
      case 'Q':
        sink.quadraticCurveTo(command.cx + offsetX, command.cy + offsetY, command.x + offsetX, command.y + offsetY);
        break;
      case 'Z':
        sink.closePath();
        break;
    }
  }
}

/** Every vertex a path visits, in order (Q contributes its end point). */
export function pathPoints(path: PathData): {x: number; y: number}[] {
  const points: {x: number; y: number}[] = [];
  for (const command of path) {
    if (command.type !== 'Z') points.push({x: command.x, y: command.y});
  }
  return points;
}

/** Open polyline through points. */
export function polylinePath(points: readonly {x: number; y: number}[], close = false): PathData {
  const commands: PathCommand[] = points.map((point, index) =>
    index === 0 ? {type: 'M', x: point.x, y: point.y} : {type: 'L', x: point.x, y: point.y},
  );
  if (close) commands.push({type: 'Z'});
  return commands;
}
