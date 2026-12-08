import {Circle, Node, Txt} from '@motion-canvas/2d';
import {colors, fonts} from '../theme';
import {getTheme} from '../themes/active-theme';
import {handCircleNode} from './doodles';

export interface NumberMarkOptions {
  text: string;
  /** Pen colour of the ring (sketch themes) or fill colour of the disc (other themes). */
  accent: string;
  /** Radius in px. */
  size?: number;
  x?: number;
  y?: number;
}

/**
 * A small numbered marker: a hand-drawn ring in sketch themes, a filled disc otherwise.
 *
 * @example
 * view.add(numberMark({text: '1', accent: colors.cyan, x: -120, y: -60}));
 */
export function numberMark(options: NumberMarkOptions): Node {
  const {text, accent, size = 23, x = 0, y = 0} = options;
  const sketched = getTheme().shape.sketch !== undefined;
  const node = new Node({x, y});
  if (sketched) {
    node.add(handCircleNode(0, 0, size, accent));
    node.add(new Txt({text, fontFamily: fonts.display, fontWeight: 700, fontSize: size * 1.1, fill: colors.ink}));
  } else {
    node.add(new Circle({size: size * 2, fill: accent}));
    node.add(new Txt({text, fontFamily: fonts.display, fontWeight: 700, fontSize: size * 1.1, fill: colors.onAccent}));
  }
  return node;
}
