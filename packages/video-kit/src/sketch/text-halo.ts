import type {TxtProps} from '@motion-canvas/2d';
import {tintedSurface} from '../theme/box-style';
import {getTheme} from '../themes/active-theme';

/**
 * Props that keep text readable on top of a hatched `Box`: a thin outline in the box's wash colour,
 * painted first, so the hatch lines never cross a letter. Empty for themes without hatching.
 *
 * @example
 * <Txt text="Fetch" fill={colors.ink} {...textHalo(colors.cyan)} />
 */
export function textHalo(accent: string): TxtProps {
  const sketch = getTheme().shape.sketch;
  if (!sketch || (sketch.fill !== 'hatch' && sketch.fill !== 'both')) return {};
  return {stroke: tintedSurface(accent), lineWidth: 7, strokeFirst: true, lineJoin: 'round'};
}
