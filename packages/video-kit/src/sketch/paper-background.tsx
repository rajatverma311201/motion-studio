import {Node, type NodeProps} from '@motion-canvas/2d';
import {getTheme} from '../themes/active-theme';
import {renderBackdrop} from './backdrop';

export interface PaperBackgroundProps extends NodeProps {
  /** Frame size in px; 1920x1080 for videos, 1080x1920 for shorts. */
  frameWidth?: number;
  frameHeight?: number;
}

/**
 * Paints `hud.backdrop` (paper or chalk board, plus the grid) behind everything. The frame is
 * rendered once into an offscreen canvas and cached; every frame is one `drawImage`.
 *
 * @example
 * view.add(<PaperBackground />);
 */
export class PaperBackground extends Node {
  private readonly frameWidth: number;
  private readonly frameHeight: number;
  private image: CanvasImageSource | null = null;
  private imageKey = '';

  public constructor(props?: PaperBackgroundProps) {
    super({cache: false, ...props});
    this.frameWidth = props?.frameWidth ?? 1920;
    this.frameHeight = props?.frameHeight ?? 1080;
  }

  protected override draw(context: CanvasRenderingContext2D): void {
    const theme = getTheme();
    const backdrop = theme.hud.backdrop;
    if (!backdrop) return;
    const key = [theme.id, theme.mode, this.frameWidth, this.frameHeight].join('|');
    if (!this.image || key !== this.imageKey) {
      this.image = renderBackdrop({
        backdrop,
        colors: theme.colors,
        gridStyle: theme.hud.gridStyle ?? 'lines',
        gridSize: theme.hud.gridVisible ? theme.hud.gridSize : 0,
        width: this.frameWidth,
        height: this.frameHeight,
        seed: theme.shape.sketch?.seed ?? 1,
      });
      this.imageKey = key;
    }
    context.drawImage(this.image, -this.frameWidth / 2, -this.frameHeight / 2);
  }
}
