#!/usr/bin/env node
/**
 * List every <Rect> in the kit and the studio and sort it into a category, so outlined shapes can be
 * drawn by hand in sketch themes (as <Box>).
 *
 *   node tools/scripts/list-rects.mjs            # counts, plus file:line of every A and B
 *   node tools/scripts/list-rects.mjs --convert  # rewrite every category A <Rect> to <Box>, fix imports
 *   node tools/scripts/list-rects.mjs --fix-imports  # add the Box import to files that use <Box> without it
 *
 * A: carries boxStyle( or tintedSurface(      -> must be <Box>
 * B: has stroke or lineWidth, no boxStyle     -> review by hand (card, chip, panel: Box; rule, divider: Rect)
 * C: only fill                                -> bars, dots, overlays stay Rect
 * D: no fill and no stroke                    -> layout, stays Rect
 *
 * The scanner reads whole opening tags (props may span many lines), so it matches braces and quotes
 * instead of grepping single lines.
 */
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = process.env.MOTION_STUDIO_ROOT
  ? path.resolve(process.env.MOTION_STUDIO_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIRS = ['packages/video-kit/src', 'apps/studio/src'];

async function* walk(dir) {
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') yield* walk(full);
    } else if (entry.name.endsWith('.tsx')) {
      yield full;
    }
  }
}

/** End index (exclusive) of the opening tag that starts at `start`, and whether it self-closes. */
export function readOpeningTag(source, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    } else if (ch === '>' && depth === 0 && source[i - 1] !== '=') {
      return {end: i + 1, selfClosing: source[i - 1] === '/'};
    }
  }
  throw new Error('unterminated tag');
}

export function classify(tag) {
  if (/\b(boxStyle|tintedSurface)\(/.test(tag)) return 'A';
  if (/\b(stroke|lineWidth)\b/.test(tag)) return 'B';
  if (/\bfill\b/.test(tag)) return 'C';
  return 'D';
}

/** Every <Rect> of a source file: where it opens, its category and where it closes. */
export function scanRects(source) {
  const rects = [];
  const stack = [];
  const pattern = /<Rect(?=[\s>/])|<\/Rect>/g;
  let match;
  while ((match = pattern.exec(source))) {
    if (match[0] === '</Rect>') {
      const open = stack.pop();
      if (open) open.closeStart = match.index;
      continue;
    }
    const {end, selfClosing} = readOpeningTag(source, match.index);
    const rect = {
      start: match.index,
      tagEnd: end,
      line: source.slice(0, match.index).split('\n').length,
      category: classify(source.slice(match.index, end)),
      closeStart: null,
    };
    rects.push(rect);
    if (!selfClosing) stack.push(rect);
    pattern.lastIndex = end;
  }
  return rects;
}

/** Rewrite category A rects to Box; returns the new source (imports are fixed by the caller). */
export function convertA(source) {
  const rects = scanRects(source).filter(rect => rect.category === 'A');
  const edits = [];
  for (const rect of rects) {
    edits.push({at: rect.start + 1, remove: 4, insert: 'Box'});
    if (rect.closeStart !== null) edits.push({at: rect.closeStart + 2, remove: 4, insert: 'Box'});
  }
  edits.sort((a, b) => b.at - a.at);
  let result = source;
  for (const edit of edits) result = result.slice(0, edit.at) + edit.insert + result.slice(edit.at + edit.remove);
  return {source: result, count: rects.length};
}

function boxImportFor(file) {
  if (file.startsWith(path.join(ROOT, 'packages/video-kit/src'))) {
    const rel = path
      .relative(path.dirname(file), path.join(ROOT, 'packages/video-kit/src/sketch/box'))
      .split(path.sep)
      .join('/');
    return `import {Box} from '${rel.startsWith('.') ? rel : `./${rel}`}';`;
  }
  return "import {Box} from '@motion-studio/video-kit';";
}

function withBoxImport(source, file) {
  const bare = source.replace(/type Box as \w+/g, '');
  if (/import\s*\{(?:[^}]*[\s,])?Box[\s,}]/.test(bare)) return source;
  const line = boxImportFor(file);
  const imports = [...source.matchAll(/^import[\s\S]*?;\s*$/gm)];
  if (imports.length === 0) return `${line}\n${source}`;
  const last = imports[imports.length - 1];
  const at = last.index + last[0].length;
  return `${source.slice(0, at)}\n${line}${source.slice(at)}`;
}

async function main() {
  if (process.argv.includes('--fix-imports')) {
    for (const dir of DIRS) {
      for await (const file of walk(path.join(ROOT, dir))) {
        const source = await readFile(file, 'utf8');
        if (!/<Box[\s>]/.test(source) || /class Box\b/.test(source)) continue;
        const next = withBoxImport(source, file);
        if (next !== source) {
          await writeFile(file, next, 'utf8');
          console.log(`import added in ${path.relative(ROOT, file)}`);
        }
      }
    }
    return;
  }
  const convert = process.argv.includes('--convert');
  const counts = {A: 0, B: 0, C: 0, D: 0};
  const lists = {A: [], B: []};
  for (const dir of DIRS) {
    for await (const file of walk(path.join(ROOT, dir))) {
      const source = await readFile(file, 'utf8');
      if (convert) {
        const {source: next, count} = convertA(source);
        if (count > 0) {
          await writeFile(file, withBoxImport(next, file), 'utf8');
          console.log(`converted ${count} in ${path.relative(ROOT, file)}`);
        }
        continue;
      }
      for (const rect of scanRects(source)) {
        counts[rect.category] += 1;
        if (rect.category === 'A' || rect.category === 'B')
          lists[rect.category].push(`${path.relative(ROOT, file)}:${rect.line}`);
      }
    }
  }
  if (convert) return;
  console.log(
    `A (boxStyle/tintedSurface): ${counts.A}\nB (stroke/lineWidth only): ${counts.B}\nC (fill only): ${counts.C}\nD (layout): ${counts.D}`,
  );
  for (const key of ['A', 'B']) {
    console.log(`\n${key}:`);
    for (const entry of lists[key]) console.log(`  ${entry}`);
  }
  if (counts.A > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
