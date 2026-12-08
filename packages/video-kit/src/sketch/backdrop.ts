import {seededRandom} from '../animation/seeded-random';
import type {ThemeBackdrop, GridStyle, ThemeColors} from '../themes/theme-types';
import {noiseField, speckPlan} from './noise';

/** Everything the painter needs; the theme data plus the frame. */
export interface BackdropInput {
  backdrop: ThemeBackdrop;
  colors: Pick<ThemeColors, 'bg' | 'grid' | 'pink'>;
  gridStyle: GridStyle;
  gridSize: number;
  width: number;
  height: number;
  seed: number;
}

/** Cool gray used for the dark mottle on paper. */
const PAPER_SHADE = '#5C616E';
const CHALK = '#FFFFFF';
const MOTTLE_DOWNSCALE = 4;

type Surface = OffscreenCanvas | HTMLCanvasElement;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function makeSurface(width: number, height: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(surface: Surface): Context {
  const context = surface.getContext('2d') as Context | null;
  if (!context) throw new Error('2d canvas context is not available');
  return context;
}

/** One low-frequency noise layer painted as a soft coloured haze. */
function paintMottle(
  target: Context,
  input: BackdropInput,
  rgb: [number, number, number],
  fx: number,
  fy: number,
  octaves: number,
  peak: number,
  seed: number,
): void {
  const w = Math.ceil(input.width / MOTTLE_DOWNSCALE);
  const h = Math.ceil(input.height / MOTTLE_DOWNSCALE);
  const field = noiseField(w, h, fx * MOTTLE_DOWNSCALE, fy * MOTTLE_DOWNSCALE, octaves, seed);
  const surface = makeSurface(w, h);
  const context = context2d(surface);
  const image = context.createImageData(w, h);
  for (let i = 0; i < field.length; i += 1) {
    // Stretch the middle of the noise range so the patches have contrast but no hard edges.
    const t = Math.min(1, Math.max(0, (field[i] - 0.3) / 0.45));
    image.data[i * 4] = rgb[0];
    image.data[i * 4 + 1] = rgb[1];
    image.data[i * 4 + 2] = rgb[2];
    image.data[i * 4 + 3] = Math.round(t * peak * 255);
  }
  context.putImageData(image, 0, 0);
  target.save();
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = 'high';
  target.drawImage(surface as CanvasImageSource, 0, 0, input.width, input.height);
  target.restore();
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

/**
 * Paint the whole backdrop into a new offscreen surface, once. Deterministic: same input, same pixels.
 *
 * @example
 * const surface = renderBackdrop(input);
 * context.drawImage(surface, -960, -540);
 */
export function renderBackdrop(input: BackdropInput): CanvasImageSource {
  const {backdrop, colors, width, height, seed} = input;
  const surface = makeSurface(width, height);
  const context = context2d(surface);
  const paper = backdrop.kind === 'paper';

  // 1. Vignette
  const cx = width * 0.5;
  const cy = height * 0.42;
  const radius = Math.max(width, height) * 0.78;
  const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, backdrop.centre);
  gradient.addColorStop(0.62, colors.bg);
  gradient.addColorStop(1, backdrop.edge);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  // 2. Colour clouds
  const blur = paper ? 72 : 41;
  for (const cloud of backdrop.clouds) {
    context.save();
    context.filter = `blur(${blur}px)`;
    context.globalAlpha = cloud.alpha;
    context.fillStyle = cloud.color;
    context.beginPath();
    context.ellipse(cloud.x * width, cloud.y * height, 400, 250, -0.3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  // 3. Eraser smudges (chalk board)
  if (!paper && backdrop.smudges > 0) {
    const random = seededRandom(seed + 3);
    for (let i = 0; i < backdrop.smudges; i += 1) {
      context.save();
      context.filter = 'blur(26px)';
      context.globalAlpha = 0.025 + random() * 0.005;
      context.fillStyle = CHALK;
      context.translate(width * (0.25 + random() * 0.5), height * (0.2 + random() * 0.6));
      context.rotate(-0.5 + random() * 1);
      context.beginPath();
      context.ellipse(0, 0, 360 + random() * 160, 40 + random() * 22, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  // 4. Low-frequency mottle
  if (paper) {
    paintMottle(context, input, hexToRgb(PAPER_SHADE), 0.0046, 0.0071, 5, backdrop.haze, seed + 11);
    paintMottle(context, input, [255, 255, 255], 0.017, 0.025, 3, backdrop.haze * 0.8, seed + 17);
  } else {
    // Chalk dust must read as smooth board, not storm clouds: keep the mottle well below the paper's.
    paintMottle(context, input, [255, 255, 255], 0.0046, 0.0071, 4, backdrop.haze * 0.45, seed + 11);
  }

  // 5. Speckle
  context.save();
  context.fillStyle = paper ? PAPER_SHADE : CHALK;
  context.strokeStyle = PAPER_SHADE;
  context.lineWidth = 1;
  context.lineCap = 'round';
  for (const speck of speckPlan(backdrop.kind, backdrop.speckle, width, height, seed + 29)) {
    context.globalAlpha = speck.alpha;
    if (paper) {
      context.beginPath();
      context.moveTo(speck.x, speck.y);
      context.lineTo(speck.x + Math.cos(speck.angle) * speck.size, speck.y + Math.sin(speck.angle) * speck.size);
      context.stroke();
    } else {
      context.beginPath();
      context.arc(speck.x, speck.y, speck.size, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();

  // 6. Grid
  paintGrid(context, input, paper);
  return surface as CanvasImageSource;
}

function paintGrid(context: Context, input: BackdropInput, paper: boolean): void {
  const {colors, gridStyle, gridSize, width, height} = input;
  if (gridSize <= 0) return;
  context.save();
  context.strokeStyle = colors.grid;
  context.fillStyle = colors.grid;
  context.lineWidth = 2;
  if (gridStyle === 'ruled') {
    for (let y = 180; y < height; y += gridSize) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    if (paper) {
      context.globalAlpha = 0.4;
      context.strokeStyle = colors.pink;
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(110, 0);
      context.lineTo(110, height);
      context.stroke();
    }
  } else if (gridStyle === 'dots') {
    for (let x = gridSize / 2; x < width; x += gridSize) {
      for (let y = gridSize / 2; y < height; y += gridSize) {
        context.beginPath();
        context.arc(x, y, 1.8, 0, Math.PI * 2);
        context.fill();
      }
    }
  } else {
    for (let x = (width / 2) % gridSize; x <= width; x += gridSize) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }
    for (let y = (height / 2) % gridSize; y <= height; y += gridSize) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
  }
  context.restore();
}
