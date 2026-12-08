import {describe, expect, it} from 'vitest';
import {tintedSurface} from '../theme/box-style';
import {setActiveTheme} from './active-theme';
import {contrastRatio, parseColor} from './color-utils';
import {themeIds, themes} from './registry';
import type {AccentSlot, ThemeMode} from './theme-types';

const ACCENTS: AccentSlot[] = ['lime', 'pink', 'cyan', 'yellow', 'violet', 'orange', 'red'];
const MODES: ThemeMode[] = ['dark', 'light'];
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** WCAG relative luminance, used to check that a variant is really dark or light. */
function relativeLuminance(color: string): number {
  const {r, g, b} = parseColor(color);
  const linear = (channel: number): number => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

describe('theme registry', () => {
  for (const id of themeIds) {
    const theme = themes[id];
    for (const mode of MODES) {
      it(`${theme.id} / ${mode} passes the look contract`, () => {
        expect(theme.id).toBe(id);
        expect(theme.id).toMatch(KEBAB);

        expect(theme.variants.dark).toBeDefined();
        expect(theme.variants.light).toBeDefined();
        expect(['dark', 'light']).toContain(theme.defaultMode);
        expect(theme.variants[theme.defaultMode]).toBeDefined();

        const {colors} = theme.variants[mode];
        for (const [key, value] of Object.entries(colors)) {
          expect(typeof value, key).toBe('string');
          expect(value.length, key).toBeGreaterThan(0);
        }

        expect(contrastRatio(colors.ink, colors.bg)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(colors.mute, colors.bg)).toBeGreaterThanOrEqual(3.5);

        for (const accent of ACCENTS) {
          expect(contrastRatio(colors.onAccent, colors[accent]), `${accent} onAccent`).toBeGreaterThanOrEqual(3);
          expect(contrastRatio(colors[accent], colors.bg), `${accent} on bg`).toBeGreaterThanOrEqual(3);
        }

        expect(contrastRatio(colors.onBrand, colors.brand), 'onBrand on brand').toBeGreaterThanOrEqual(4.5);

        const red = parseColor(colors.red);
        expect(red.r, 'red has more red than green').toBeGreaterThan(red.g);
        expect(red.r, 'red has more red than blue').toBeGreaterThan(red.b);
        const lime = parseColor(colors.lime);
        expect(lime.g, 'lime has more green than red').toBeGreaterThan(lime.r);
        expect(lime.g, 'lime has more green than blue').toBeGreaterThan(lime.b);

        const bgLuminance = relativeLuminance(colors.bg);
        const inkLuminance = relativeLuminance(colors.ink);
        if (mode === 'dark') {
          expect(bgLuminance, 'dark bg is dark').toBeLessThan(0.2);
          expect(inkLuminance, 'dark ink is lighter than bg').toBeGreaterThan(bgLuminance);
        } else {
          expect(bgLuminance, 'light bg is light').toBeGreaterThan(0.5);
          expect(inkLuminance, 'light ink is darker than bg').toBeLessThan(bgLuminance);
        }

        expect(theme.fonts.mono).toMatch(/monospace/i);
        expect(theme.fonts.stylesheet.startsWith('https://fonts.googleapis.com/')).toBe(true);
      });
    }
  }
});

describe('sketch themes', () => {
  for (const id of themeIds) {
    const theme = themes[id];
    for (const mode of MODES) {
      const variant = theme.variants[mode];
      const sketch = variant.shape.sketch;
      if (!sketch) continue;
      it(`${theme.id} / ${mode} keeps text readable on the wash and keeps the sketch values sane`, () => {
        setActiveTheme(theme.id, mode);
        for (const accent of ACCENTS) {
          const wash = tintedSurface(variant.colors[accent]);
          expect(contrastRatio(variant.colors.ink, wash), `ink on ${accent} wash`).toBeGreaterThanOrEqual(4.5);
        }
        expect(sketch.roughness).toBeGreaterThanOrEqual(0);
        expect(sketch.roughness).toBeLessThanOrEqual(4);
        expect(sketch.washAmount).toBeGreaterThanOrEqual(0.05);
        expect(sketch.washAmount).toBeLessThanOrEqual(0.4);
        expect(sketch.hatchGap).toBeGreaterThanOrEqual(7);
        expect(sketch.hatchGap).toBeLessThanOrEqual(30);
        expect(sketch.hatchAlpha).toBeGreaterThanOrEqual(0);
        expect(sketch.hatchAlpha).toBeLessThanOrEqual(0.5);
        expect([1, 2]).toContain(sketch.passes);
        expect(theme.fonts.sans.length).toBeGreaterThan(0);
        expect(theme.fonts.display.length).toBeGreaterThan(0);
        expect(theme.fonts.mono).toMatch(/monospace/i);
      });
    }
  }
});

describe('themes with a backdrop', () => {
  for (const id of themeIds) {
    const theme = themes[id];
    for (const mode of MODES) {
      const {colors, hud} = theme.variants[mode];
      const backdrop = hud.backdrop;
      if (!backdrop) continue;
      it(`${theme.id} / ${mode} backdrop keeps ink, mute and every accent readable`, () => {
        expect(contrastRatio(colors.ink, backdrop.centre)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(colors.ink, backdrop.edge)).toBeGreaterThanOrEqual(7);
        expect(contrastRatio(colors.mute, backdrop.edge)).toBeGreaterThanOrEqual(3.5);
        for (const accent of ACCENTS) {
          expect(contrastRatio(colors[accent], backdrop.edge), `${accent} on edge`).toBeGreaterThanOrEqual(2.9);
          expect(contrastRatio(colors[accent], backdrop.centre), `${accent} on centre`).toBeGreaterThanOrEqual(3);
        }
        expect(backdrop.speckle).toBeGreaterThanOrEqual(0);
        expect(backdrop.speckle).toBeLessThanOrEqual(1);
        expect(backdrop.haze).toBeGreaterThanOrEqual(0);
        expect(backdrop.haze).toBeLessThanOrEqual(backdrop.kind === 'chalkboard' ? 0.08 : 0.2);
        for (const cloud of backdrop.clouds) {
          expect(cloud.alpha).toBeGreaterThanOrEqual(0.035);
          expect(cloud.alpha).toBeLessThanOrEqual(0.1);
          expect(cloud.x).toBeGreaterThanOrEqual(0);
          expect(cloud.x).toBeLessThanOrEqual(1);
          expect(cloud.y).toBeGreaterThanOrEqual(0);
          expect(cloud.y).toBeLessThanOrEqual(1);
        }
        if (backdrop.kind === 'paper') expect(backdrop.smudges).toBe(0);
        else expect(backdrop.smudges).toBeLessThanOrEqual(3);
      });
    }
  }
});
