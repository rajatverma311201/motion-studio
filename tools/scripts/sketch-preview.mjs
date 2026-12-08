#!/usr/bin/env node
/**
 * Fast static preview of a sketch theme. It does not start Motion Canvas: it draws one SVG sheet
 * from the pure sketch geometry and the theme data, then rasterises it with Chromium.
 *
 *   pnpm preview:sketch                                  # sketchbook, light and dark
 *   pnpm preview:sketch --theme sketchbook --mode dark
 *
 * Output: apps/studio/preview/<theme>-<mode>.png (git-ignored), 1920x1080.
 *
 * Set CHROMIUM_PATH to use a Chromium other than the one Playwright downloaded.
 *
 * The paper is an approximation (SVG turbulence stands in for the canvas value noise), so judge
 * shapes, colours and proportions here, and the paper texture in the studio.
 */
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = process.env.MOTION_STUDIO_ROOT
  ? path.resolve(process.env.MOTION_STUDIO_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = file => pathToFileURL(path.join(ROOT, 'packages/video-kit/src', file)).href;

const {themes} = await import(src('themes/registry.ts'));
const geometry = await import(src('sketch/sketch-geometry.ts'));
const {toSvgPath} = await import(src('sketch/path-data.ts'));
const {speckPlan} = await import(src('sketch/noise.ts'));
const {mix} = await import(src('themes/color-utils.ts'));

const W = 1920;
const H = 1080;

function parseArgs(argv) {
  const out = {theme: 'sketchbook', modes: ['light', 'dark']};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--theme') out.theme = argv[++i];
    else if (argv[i] === '--mode') out.modes = [argv[++i]];
  }
  return out;
}

const esc = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Everything for one sheet, built as SVG strings. */
export function buildSheet(theme, mode) {
  const {colors, shape, hud} = theme.variants[mode];
  const sketch = shape.sketch;
  if (!sketch) throw new Error(`${theme.id} has no sketch block`);
  const backdrop = hud.backdrop;
  const parts = [];
  const defs = [];
  let seedCounter = 0;
  const nextSeed = () => sketch.seed * 1000 + ++seedCounter;

  // --- backdrop -----------------------------------------------------------------------------
  if (backdrop) {
    defs.push(`<radialGradient id="vig" gradientUnits="userSpaceOnUse" cx="${W * 0.5}" cy="${H * 0.42}" r="${Math.max(W, H) * 0.78}">
      <stop offset="0" stop-color="${backdrop.centre}"/><stop offset="0.62" stop-color="${colors.bg}"/><stop offset="1" stop-color="${backdrop.edge}"/></radialGradient>`);
    parts.push(`<rect width="${W}" height="${H}" fill="url(#vig)"/>`);
    const blur = backdrop.kind === 'paper' ? 72 : 41;
    defs.push(
      `<filter id="cloud" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur / 2}"/></filter>`,
    );
    for (const c of backdrop.clouds) {
      parts.push(
        `<ellipse cx="${c.x * W}" cy="${c.y * H}" rx="400" ry="250" transform="rotate(-17 ${c.x * W} ${c.y * H})" fill="${c.color}" opacity="${c.alpha}" filter="url(#cloud)"/>`,
      );
    }
    if (backdrop.kind === 'chalkboard') {
      defs.push(
        `<filter id="smudge" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="13"/></filter>`,
      );
      for (let i = 0; i < backdrop.smudges; i += 1) {
        parts.push(
          `<ellipse cx="${W * (0.3 + i * 0.35)}" cy="${H * (0.35 + i * 0.25)}" rx="${420 + i * 60}" ry="46" transform="rotate(${-18 + i * 30} ${W * (0.3 + i * 0.35)} ${H * (0.35 + i * 0.25)})" fill="#fff" opacity="0.027" filter="url(#smudge)"/>`,
        );
      }
    }
    const mottle = (id, fx, fy, oct, rgb, opacity, seed) => {
      defs.push(`<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${fx} ${fy}" numOctaves="${oct}" seed="${seed}"/>
        <feColorMatrix type="matrix" values="0 0 0 0 ${rgb[0]} 0 0 0 0 ${rgb[1]} 0 0 0 0 ${rgb[2]} 0 0 0 2.4 -0.9"/></filter>`);
      parts.push(`<rect width="${W}" height="${H}" filter="url(#${id})" opacity="${opacity}"/>`);
    };
    if (backdrop.kind === 'paper') {
      mottle('m1', 0.0046, 0.0071, 5, [0.36, 0.38, 0.43], backdrop.haze * 1.5, 3);
      mottle('m2', 0.017, 0.025, 3, [1, 1, 1], backdrop.haze * 1.2, 5);
    } else {
      mottle('m1', 0.0046, 0.0071, 4, [1, 1, 1], backdrop.haze * 0.5, 3);
    }
    const specks = speckPlan(backdrop.kind, backdrop.speckle, W, H, sketch.seed + 29);
    const dots = [];
    for (const s of specks) {
      if (backdrop.kind === 'paper') {
        dots.push(
          `<line x1="${s.x.toFixed(1)}" y1="${s.y.toFixed(1)}" x2="${(s.x + Math.cos(s.angle) * s.size).toFixed(1)}" y2="${(s.y + Math.sin(s.angle) * s.size).toFixed(1)}" stroke="#5C616E" stroke-opacity="${s.alpha.toFixed(2)}"/>`,
        );
      } else {
        dots.push(
          `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${s.size.toFixed(1)}" fill="#fff" fill-opacity="${s.alpha.toFixed(2)}"/>`,
        );
      }
    }
    parts.push(`<g>${dots.join('')}</g>`);
    if (hud.gridVisible && hud.gridStyle === 'ruled') {
      for (let y = 180; y < H; y += hud.gridSize)
        parts.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${colors.grid}" stroke-width="2"/>`);
      if (backdrop.kind === 'paper')
        parts.push(
          `<line x1="110" y1="0" x2="110" y2="${H}" stroke="${colors.pink}" stroke-opacity="0.4" stroke-width="2.5"/>`,
        );
    }
  } else {
    parts.push(`<rect width="${W}" height="${H}" fill="${colors.bg}"/>`);
  }

  // --- drawing helpers -----------------------------------------------------------------------
  const stroke = (path, color, width, extra = '') =>
    `<path d="${toSvgPath(path)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const wash = accent => (sketch.fill === 'none' ? colors.surf : mix(colors.surf, accent, sketch.washAmount));

  let clipId = 0;
  const box = (x, y, w, h, accent, {radius = 20, dashed = false, fill = true, fillColor = null, hatch = true} = {}) => {
    const seed = nextSeed();
    const paths = geometry.sketchRect(w, h, radius, {roughness: sketch.roughness, seed, passes: sketch.passes});
    const id = `clip${++clipId}`;
    let out = `<g transform="translate(${x} ${y})">`;
    out += `<clipPath id="${id}"><path d="${toSvgPath(paths[0])}"/></clipPath>`;
    if (fill) out += `<path d="${toSvgPath(paths[0])}" fill="${fillColor ?? wash(accent)}"/>`;
    if ((sketch.fill === 'hatch' || sketch.fill === 'both') && !dashed && hatch) {
      const lines = geometry.hatchLines(w, h, sketch.hatchGap, seed, 1.2);
      out += `<g clip-path="url(#${id})" stroke="${accent}" stroke-opacity="${sketch.hatchAlpha}" stroke-width="1.9" stroke-linecap="round">${lines
        .map(
          l =>
            `<line x1="${l.x1.toFixed(1)}" y1="${l.y1.toFixed(1)}" x2="${l.x2.toFixed(1)}" y2="${l.y2.toFixed(1)}"/>`,
        )
        .join('')}</g>`;
    }
    const dash = dashed ? `stroke-dasharray="${sketch.dashed.join(' ')}"` : '';
    paths.forEach((p, i) => {
      out += stroke(p, accent, i === 0 ? 3.8 : 2.7, `${dash} ${i === 0 ? '' : 'opacity="0.55"'}`);
    });
    return `${out}</g>`;
  };
  const text = (
    x,
    y,
    content,
    {size = 30, fill = colors.ink, family = 'sans', weight = 400, anchor = 'middle', halo = null, spacing = 0} = {},
  ) => {
    // Offline, the web fonts are missing: slot a locally installed hand font in before the generic fallback.
    const fam = theme.fonts[family].replace(/, cursive$/, ', "Comic Relief", cursive');
    const haloAttr = halo ? `stroke="${halo}" stroke-width="7" paint-order="stroke" stroke-linejoin="round"` : '';
    return `<text x="${x}" y="${y}" font-family='${fam}' font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}" ${haloAttr}>${esc(content)}</text>`;
  };
  const arrow = (points, color, {dotted = false, heads = true} = {}) => {
    const seed = nextSeed();
    const [first, second] = geometry.sketchPolyline(points, {roughness: sketch.roughness * 0.6, seed, passes: 2});
    const caps = dotted ? 'stroke-dasharray="0.1 14"' : '';
    let out =
      stroke(first, color, 3.8, caps) +
      stroke(second, color, 2.7, `${caps} opacity="0.5" transform="translate(1.3 -1.1)"`);
    if (heads) {
      const tip = points[points.length - 1];
      const prev = points[points.length - 2];
      const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      const arm = 23;
      const a1 = angle + Math.PI - 0.5;
      const a2 = angle + Math.PI + 0.5;
      out += `<polyline points="${tip.x + Math.cos(a1) * arm},${tip.y + Math.sin(a1) * arm} ${tip.x},${tip.y} ${tip.x + Math.cos(a2) * arm},${tip.y + Math.sin(a2) * arm}" fill="none" stroke="${color}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return out;
  };
  const circled = (cx, cy, label, color) =>
    stroke(geometry.handCircle(cx, cy, 23, nextSeed()), color, 3.4) +
    text(cx, cy + 9, label, {size: 25, family: 'display', weight: 700, fill: colors.ink});

  // --- the sample slide ---------------------------------------------------------------------
  const accents = [colors.cyan, colors.lime, colors.violet, colors.orange];
  const names = ['FETCH', 'DECODE', 'EXECUTE', 'STORE'];
  const subs = ['read the next', 'work out what', 'do the work', 'write back'];

  parts.push(text(960, 130, 'The Instruction Cycle', {size: 108, family: 'display', weight: 700}));
  const [sq1, sq2] = geometry.squiggleUnderline(560, 1360, 168, nextSeed());
  parts.push(
    stroke(sq1, colors.brand, geometry.SQUIGGLE_WIDTHS[0]),
    stroke(sq2, colors.brand, geometry.SQUIGGLE_WIDTHS[1]),
  );
  parts.push(
    `<path d="M1590 60 l9 22 24 2 -18 16 6 24 -21 -13 -21 13 6 -24 -18 -16 24 -2z" fill="none" stroke="${colors.yellow}" stroke-width="4" stroke-linejoin="round"/>`,
  );

  accents.forEach((accent, i) => {
    const x = 290 + i * 450;
    parts.push(box(x, 360, 330, 170, accent));
    parts.push(text(x, 355, names[i], {size: 42, family: 'display', weight: 700, halo: wash(accent)}));
    parts.push(text(x, 400, subs[i], {size: 28, fill: colors.mute, halo: wash(accent)}));
    parts.push(circled(x - 150, 282, String(i + 1), accent));
    if (i < 3)
      parts.push(
        arrow(
          [
            {x: x + 175, y: 360},
            {x: x + 275, y: 360},
          ],
          colors.ink,
        ),
      );
  });

  parts.push(box(960, 640, 360, 110, colors.red));
  parts.push(text(960, 650, 'LOOP BACK', {size: 38, family: 'display', weight: 700, halo: wash(colors.red)}));
  parts.push(
    arrow(
      [
        {x: 790, y: 640},
        {x: 330, y: 560},
      ],
      colors.red,
      {dotted: true},
    ),
  );
  parts.push(
    arrow(
      [
        {x: 1140, y: 640},
        {x: 1590, y: 560},
      ],
      colors.red,
      {dotted: true},
    ),
  );

  parts.push(box(360, 850, 560, 250, colors.cyan, {radius: 28, dashed: true, fill: false}));
  parts.push(text(360, 760, 'REGISTERS', {size: 26, family: 'mono', weight: 700, fill: colors.cyan, halo: colors.bg}));
  [colors.pink, colors.cyan, colors.lime].forEach((accent, i) => {
    parts.push(box(210 + i * 150, 860, 120, 70, accent, {radius: 14}));
    parts.push(
      text(210 + i * 150, 870, ['PC', 'IR', 'ACC'][i], {size: 28, family: 'mono', weight: 700, halo: wash(accent)}),
    );
  });

  parts.push(box(1380, 850, 440, 200, colors.lime));
  parts.push(text(1380, 835, 'Result', {size: 56, family: 'display', weight: 700, halo: wash(colors.lime)}));
  parts.push(circled(1380, 910, '✓', colors.lime));
  parts.push(box(1000, 850, 220, 54, colors.violet, {radius: 12}));
  parts.push(text(1000, 860, 'ADD R1, R2', {size: 24, family: 'mono', weight: 700, halo: wash(colors.violet)}));
  if (sketch.highlight) {
    const band = geometry.highlightBand(870, 886, 260, 50, nextSeed());
    parts.push(`<path d="${toSvgPath(band)}" fill="${sketch.highlight}" fill-opacity="${sketch.highlightAlpha}"/>`);
  }
  parts.push(text(1000, 924, 'highlighted word', {size: 30, fill: colors.ink}));

  // taped note caption (rotation 0.6 degrees, constant)
  parts.push(`<g transform="rotate(0.6 960 1002)">`);
  parts.push(box(960, 1002, 1740, 78, colors.brand, {radius: 14, fillColor: colors.surf2, hatch: false}));
  for (const [tx, color] of [
    [140, colors.pink],
    [1780, colors.cyan],
  ]) {
    const tape = geometry.tapeStrip(nextSeed());
    parts.push(
      `<path d="${toSvgPath(tape.path)}" transform="translate(${tx} 966) rotate(${tape.rotation.toFixed(1)})" fill="${color}" fill-opacity="0.55"/>`,
    );
  }
  parts.push(text(180, 1012, 'NOTE', {size: 26, family: 'display', weight: 700, fill: colors.brand, anchor: 'start'}));
  parts.push(text(300, 1013, 'The CPU repeats this loop billions of times a second.', {size: 31, anchor: 'start'}));
  parts.push('</g>');

  parts.push(text(960, 1072, `${theme.name} · ${mode}`, {size: 16, family: 'mono', fill: colors.mute}));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${parts.join('\n')}</svg>`;
}

async function main() {
  const {theme: id, modes} = parseArgs(process.argv.slice(2));
  const theme = themes[id];
  if (!theme) throw new Error(`unknown theme "${id}"; known: ${Object.keys(themes).join(', ')}`);
  const outDir = path.join(ROOT, 'apps/studio/preview');
  await mkdir(outDir, {recursive: true});

  const require = createRequire(path.join(ROOT, 'tools/snapshots/package.json'));
  const {chromium} = require('playwright');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {});
  try {
    const page = await browser.newPage({viewport: {width: W, height: H}, deviceScaleFactor: 1});
    const stylesheet = theme.fonts.stylesheet;
    for (const mode of modes) {
      const svg = buildSheet(theme, mode);
      const html = `<!doctype html><html><head><link rel="stylesheet" href="${stylesheet}"></head><body style="margin:0">${svg}</body></html>`;
      await page
        .setContent(html, {waitUntil: 'load', timeout: 8000})
        .catch(() => page.setContent(html.replace(/<link[^>]*>/, '')));
      await page.evaluate(() => document.fonts.ready);
      const file = path.join(outDir, `${id}-${mode}.png`);
      await page.screenshot({path: file});
      console.log(`wrote ${path.relative(ROOT, file)}`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
