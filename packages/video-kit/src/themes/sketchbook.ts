import type {Theme} from './theme-types';

const SANS = '"Patrick Hand", "Comic Sans MS", "Segoe Print", cursive';
const DISPLAY = 'Kalam, "Patrick Hand", "Comic Sans MS", cursive';
const MONO = '"Courier Prime", "Courier New", Courier, monospace';
const STYLESHEET =
  'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Kalam:wght@400;700&family=Courier+Prime:wght@400;700&display=swap';

/**
 * Hand-drawn notebook look: gray ruled paper with pen-ink outlines and thin hatching in light mode,
 * a dark gray-black chalk board with pastel chalk in dark mode. Boxes and connectors are drawn by
 * hand (see `Box` and `SketchLine`); the backdrop is painted once and cached.
 *
 * @example
 * setActiveTheme(sketchbookTheme.id, 'light');
 */
export const sketchbookTheme: Theme = {
  id: 'sketchbook',
  name: 'Sketchbook',
  family: 'sketch',
  description: 'Hand-drawn notebook: wobbly pen outlines, hatching, ruled gray paper and a chalk board.',
  defaultMode: 'light',
  fonts: {
    sans: SANS,
    mono: MONO,
    display: DISPLAY,
    stylesheet: STYLESHEET,
  },
  variants: {
    dark: {
      colors: {
        bg: '#16181C',
        grid: 'rgba(246,241,227,0.05)',
        surf: '#1E2126',
        surf2: '#282C33',
        code: '#111317',
        ink: '#F6F1E3',
        onAccent: '#16181C',
        border: '#F6F1E3',
        mute: '#A9B6C8',
        dim: '#363B43',
        brand: '#FFD84A',
        onBrand: '#16181C',
        lime: '#9BF06B',
        pink: '#FF8CBA',
        cyan: '#62D0FF',
        yellow: '#FFD84A',
        violet: '#B79CFF',
        orange: '#FFA05C',
        red: '#FF7B7B',
        redBg: '#4A2A33',
        limeBg: '#24432F',
      },
      shape: {
        radiusScale: 1,
        borderWidthScale: 0.95,
        elevation: 'none',
        elevationScale: 1,
        sketch: {
          roughness: 2.5,
          passes: 2,
          seed: 11,
          strokeFrom: 'accent',
          fill: 'hatch',
          washAmount: 0.2,
          hatchGap: 13,
          hatchAlpha: 0.25,
          dashed: [17, 12],
          highlight: '#FFD84A',
          highlightAlpha: 0.34,
        },
      },
      hud: {
        gridSize: 53,
        gridVisible: true,
        gridStyle: 'ruled',
        captionStyle: 'note',
        captionLabel: 'NOTE',
        titleStyle: 'scribble',
        backdrop: {
          kind: 'chalkboard',
          centre: '#23272D',
          edge: '#0A0B0D',
          speckle: 0.2,
          haze: 0.07,
          clouds: [
            {color: '#62D0FF', x: 0.16, y: 0.22, alpha: 0.06},
            {color: '#FF8CBA', x: 0.86, y: 0.84, alpha: 0.045},
            {color: '#B79CFF', x: 0.78, y: 0.18, alpha: 0.04},
          ],
          smudges: 2,
        },
      },
    },
    light: {
      colors: {
        bg: '#E9EBEE',
        grid: 'rgba(22,119,216,0.16)',
        surf: '#F7F8FA',
        surf2: '#DFE2E7',
        code: '#F3F4F6',
        ink: '#1B2559',
        onAccent: '#FFFFFF',
        border: '#1B2559',
        mute: '#5A6288',
        dim: '#C5CAD2',
        brand: '#DC2574',
        onBrand: '#FFFFFF',
        lime: '#12915A',
        pink: '#DC2574',
        cyan: '#1677D8',
        yellow: '#A86D00',
        violet: '#7140E0',
        orange: '#D94E08',
        red: '#DB2F2F',
        redBg: '#FADCD6',
        limeBg: '#D6EFE0',
      },
      shape: {
        radiusScale: 1,
        borderWidthScale: 0.95,
        elevation: 'none',
        elevationScale: 1,
        sketch: {
          roughness: 2.2,
          passes: 2,
          seed: 7,
          strokeFrom: 'accent',
          fill: 'hatch',
          washAmount: 0.2,
          hatchGap: 13,
          hatchAlpha: 0.28,
          dashed: [17, 12],
          highlight: '#FFE04A',
          highlightAlpha: 0.6,
        },
      },
      hud: {
        gridSize: 53,
        gridVisible: true,
        gridStyle: 'ruled',
        captionStyle: 'note',
        captionLabel: 'NOTE',
        titleStyle: 'scribble',
        backdrop: {
          kind: 'paper',
          centre: '#F2F3F5',
          edge: '#DADDE2',
          speckle: 0.5,
          haze: 0.12,
          clouds: [
            {color: '#FF8CBA', x: 0.14, y: 0.19, alpha: 0.06},
            {color: '#62B6FF', x: 0.88, y: 0.84, alpha: 0.07},
            {color: '#9B8CFF', x: 0.81, y: 0.17, alpha: 0.05},
          ],
          smudges: 0,
        },
      },
    },
  },
};
