import {afterEach, describe, expect, it} from 'vitest';
import {setActiveTheme} from '../themes/active-theme';
import {neubrutalTheme} from '../themes/neubrutal';
import {DEFAULT_THEME_ID, registerTheme} from '../themes/registry';
import type {Theme, ThemeMode, ThemeSketch} from '../themes/theme-types';
import {noiseField, speckPlan, valueNoise} from './noise';
import {nextSketchSeed, resetSketchSeeds} from './sketch-seed';
import {textHalo} from './text-halo';

const SKETCH: ThemeSketch = {
  roughness: 2,
  passes: 2,
  seed: 5,
  strokeFrom: 'accent',
  fill: 'hatch',
  washAmount: 0.2,
  hatchGap: 13,
  hatchAlpha: 0.3,
  dashed: [17, 12],
  highlight: '#FFE04A',
  highlightAlpha: 0.6,
};

function useSketch(id: string, sketch: ThemeSketch | undefined, mode: ThemeMode = 'dark'): void {
  const base = neubrutalTheme.variants[mode];
  const variant = {...base, shape: {...base.shape, elevation: 'none' as const, sketch}};
  const theme: Theme = {...neubrutalTheme, id, defaultMode: mode, variants: {dark: variant, light: variant}};
  registerTheme(theme);
  setActiveTheme(id, mode);
}

afterEach(() => setActiveTheme(DEFAULT_THEME_ID));

describe('sketch seeds', () => {
  it('counts per node and restarts on reset', () => {
    resetSketchSeeds();
    const first = [nextSketchSeed(7), nextSketchSeed(7), nextSketchSeed(7)];
    expect(new Set(first).size).toBe(3);
    resetSketchSeeds();
    expect([nextSketchSeed(7), nextSketchSeed(7), nextSketchSeed(7)]).toEqual(first);
  });

  it('depends on the theme seed', () => {
    resetSketchSeeds();
    const a = nextSketchSeed(7);
    resetSketchSeeds();
    expect(nextSketchSeed(8)).not.toBe(a);
  });
});

describe('textHalo', () => {
  it('is empty for a theme without sketch', () => {
    useSketch('halo-none', undefined);
    expect(textHalo('#ff0000')).toEqual({});
  });

  it('is empty when the fill is a flat wash or none', () => {
    useSketch('halo-wash', {...SKETCH, fill: 'wash'});
    expect(textHalo('#ff0000')).toEqual({});
    useSketch('halo-nofill', {...SKETCH, fill: 'none'});
    expect(textHalo('#ff0000')).toEqual({});
  });

  it('outlines text in the wash colour, painted first, for hatch and both', () => {
    for (const fill of ['hatch', 'both'] as const) {
      useSketch(`halo-${fill}`, {...SKETCH, fill});
      const props = textHalo('#ff0000');
      expect(props.lineWidth).toBe(7);
      expect(props.strokeFirst).toBe(true);
      expect(typeof props.stroke).toBe('string');
    }
  });
});

describe('noise', () => {
  it('is deterministic and stays in 0..1', () => {
    const a = noiseField(40, 30, 0.1, 0.12, 4, 9);
    const b = noiseField(40, 30, 0.1, 0.12, 4, 9);
    expect(Array.from(a)).toEqual(Array.from(b));
    for (const value of a) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(Array.from(noiseField(40, 30, 0.1, 0.12, 4, 10))).not.toEqual(Array.from(a));
  });

  it('is smooth: neighbouring samples differ little', () => {
    for (let x = 0; x < 20; x += 0.1) {
      expect(Math.abs(valueNoise(3, x + 0.1, 2) - valueNoise(3, x, 2))).toBeLessThan(0.35);
    }
  });
});

describe('speckPlan', () => {
  it('is deterministic, inside the frame and denser for higher density', () => {
    const a = speckPlan('paper', 0.5, 1920, 1080, 4);
    expect(a).toEqual(speckPlan('paper', 0.5, 1920, 1080, 4));
    expect(a.length).toBeGreaterThan(1000);
    for (const speck of a) {
      expect(speck.x).toBeGreaterThanOrEqual(0);
      expect(speck.x).toBeLessThanOrEqual(1920);
      expect(Math.abs(speck.angle)).toBeLessThan(0.4);
    }
    expect(speckPlan('paper', 1, 1920, 1080, 4).length).toBeGreaterThan(a.length);
  });

  it('uses tiny dots on the chalk board', () => {
    for (const speck of speckPlan('chalkboard', 0.2, 1920, 1080, 4)) expect(speck.size).toBeLessThan(2.5);
  });
});
