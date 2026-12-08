import {afterEach, describe, expect, it} from 'vitest';
import {boxStyle, radius, tintedSurface, washedSurface} from './box-style';
import {setActiveTheme} from '../themes/active-theme';
import {mix, withAlpha} from '../themes/color-utils';
import {neubrutalTheme} from '../themes/neubrutal';
import {DEFAULT_THEME_ID, registerTheme} from '../themes/registry';
import {SOFT_SHADOW_DARK, SOFT_SHADOW_LIGHT} from './shadows';
import type {ElevationStyle, Theme, ThemeMode, ThemeShape, ThemeSketch} from '../themes/theme-types';

function accent(): string {
  return neubrutalTheme.variants.dark.colors.pink;
}

function stubTheme(id: string, mode: ThemeMode, shape: Partial<ThemeShape>): void {
  const base = neubrutalTheme.variants[mode];
  const theme: Theme = {
    ...neubrutalTheme,
    id,
    defaultMode: mode,
    variants: {
      dark: {...base, shape: {...base.shape, ...shape}},
      light: {...base, shape: {...base.shape, ...shape}},
    },
  };
  registerTheme(theme);
  setActiveTheme(id, mode);
}

function useElevation(id: string, elevation: ElevationStyle, overrides: Partial<ThemeShape> = {}): void {
  stubTheme(id, 'dark', {elevation, ...overrides});
}

afterEach(() => setActiveTheme(DEFAULT_THEME_ID));

const SKETCH: ThemeSketch = {
  roughness: 2,
  passes: 2,
  seed: 1,
  strokeFrom: 'accent',
  fill: 'hatch',
  washAmount: 0.2,
  hatchGap: 13,
  hatchAlpha: 0.3,
  dashed: [17, 12],
  highlight: '#FFE04A',
  highlightAlpha: 0.6,
};

describe('tintedSurface', () => {
  it('keeps the plain surface for hard shadows and glows', () => {
    useElevation('test-tint-hard', 'hard');
    expect(tintedSurface(accent())).toBe(neubrutalTheme.variants.dark.colors.surf);
  });

  it('tints the surface for soft and flat themes', () => {
    useElevation('test-tint-none', 'none');
    expect(tintedSurface(accent())).not.toBe(neubrutalTheme.variants.dark.colors.surf);
  });

  it('washes the surface with the pen colour in sketch themes, except for fill none', () => {
    const {colors} = neubrutalTheme.variants.dark;
    useElevation('test-tint-sketch', 'none', {sketch: SKETCH});
    expect(tintedSurface(accent())).toBe(mix(colors.surf, accent(), 0.2));
    for (const fill of ['wash', 'both'] as const) {
      useElevation(`test-tint-${fill}`, 'none', {sketch: {...SKETCH, fill}});
      expect(tintedSurface(accent())).toBe(mix(colors.surf, accent(), 0.2));
    }
    useElevation('test-tint-sketch-none', 'none', {sketch: {...SKETCH, fill: 'none'}});
    expect(tintedSurface(accent())).toBe(colors.surf);
  });
});

describe('washedSurface', () => {
  it('is the plain colour in every theme without sketch', () => {
    useElevation('test-wash-plain', 'none');
    const {colors} = neubrutalTheme.variants.dark;
    expect(washedSurface(accent())).toBe(colors.surf);
    expect(washedSurface(accent(), colors.surf2)).toBe(colors.surf2);
  });

  it('is the pen-colour wash in a sketch theme', () => {
    useElevation('test-wash-sketch', 'none', {sketch: SKETCH});
    expect(washedSurface(accent(), '#123456')).toBe(tintedSurface(accent()));
  });
});

describe('boxStyle', () => {
  it('strokes with the accent when a sketch theme asks for it, keeping the border width rule', () => {
    useElevation('test-sketch-accent', 'none', {sketch: SKETCH, borderWidthScale: 0.95});
    const props = boxStyle(accent(), 8, 4);
    expect(props.stroke).toBe(accent());
    expect(props.lineWidth).toBeCloseTo(3.8, 6);
  });

  it('strokes with the border colour when the sketch asks for it', () => {
    useElevation('test-sketch-border', 'none', {sketch: {...SKETCH, strokeFrom: 'border'}});
    expect(boxStyle(accent()).stroke).toBe(neubrutalTheme.variants.dark.colors.border);
  });

  it('keeps the hard offset shadow and border', () => {
    useElevation('test-hard', 'hard');
    const props = boxStyle(accent());
    expect(props.shadowColor).toBe(accent());
    expect(props.shadowBlur).toBe(0);
    expect(props.shadowOffset).toEqual([8, 8]);
    expect(props.stroke).toBe(neubrutalTheme.variants.dark.colors.border);
    expect(props.lineWidth).toBe(4);
  });

  it('uses a soft shadow in dark and light modes', () => {
    stubTheme('test-soft-dark', 'dark', {elevation: 'soft'});
    expect(boxStyle(accent()).shadowColor).toBe(withAlpha(SOFT_SHADOW_DARK, 0.28));
    expect(boxStyle(accent()).shadowOffset).toEqual([0, 6.4]);

    stubTheme('test-soft-light', 'light', {elevation: 'soft'});
    expect(boxStyle(accent()).shadowColor).toBe(withAlpha(SOFT_SHADOW_LIGHT, 0.16));
  });

  it('uses an accent glow', () => {
    useElevation('test-glow', 'glow');
    const props = boxStyle(accent());
    expect(props.shadowColor).toBe(accent());
    expect(props.shadowBlur).toBe(20);
    expect(props.shadowOffset).toEqual([0, 0]);
  });

  it('has no shadow for the none elevation', () => {
    useElevation('test-none', 'none');
    const props = boxStyle(accent());
    expect('shadowColor' in props).toBe(false);
    expect('shadowBlur' in props).toBe(false);
    expect('shadowOffset' in props).toBe(false);
    expect(props.stroke).toBe(neubrutalTheme.variants.dark.colors.border);
  });

  it('has no stroke for a borderless theme', () => {
    useElevation('test-borderless', 'hard', {borderWidthScale: 0});
    const props = boxStyle(accent());
    expect('stroke' in props).toBe(false);
    expect(props.lineWidth).toBe(0);
  });

  it('scales radii but leaves pills alone', () => {
    useElevation('test-radius', 'hard', {radiusScale: 2});
    expect(radius(20)).toBe(40);
    expect(radius(999)).toBe(999);
    expect(radius([20, 10, 0, 100])).toEqual([40, 20, 0, 100]);
  });
});
