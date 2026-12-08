import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const TSX = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;

/** The kit is TypeScript, so the sheet builder runs in a child process with the tsx loader. */
function run(body) {
  const script = `
    import {buildSheet} from ${JSON.stringify(pathToFileURL(path.join(DIR, 'sketch-preview.mjs')).href)};
    import {themes, themeIds} from ${JSON.stringify(pathToFileURL(path.join(DIR, '../../packages/video-kit/src/themes/registry.ts')).href)};
    ${body}
  `;
  const result = spawnSync(process.execPath, ['--import', TSX, '--input-type=module', '-e', script], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('builds a well-formed SVG sheet for every sketch theme and mode', () => {
  const sheets = run(`
    const out = [];
    for (const id of themeIds) for (const mode of ['light', 'dark']) {
      if (!themes[id].variants[mode].shape.sketch) continue;
      out.push({id, mode, svg: buildSheet(themes[id], mode)});
    }
    console.log(JSON.stringify(out));
  `);
  assert.ok(sheets.length >= 2, 'at least the sketchbook theme is covered');
  for (const {id, mode, svg} of sheets) {
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${id}/${mode} is one svg`);
    assert.ok(!/NaN|undefined/.test(svg), `${id}/${mode} has no NaN or undefined`);
    assert.ok(svg.includes('Instruction Cycle'));
  }
});

test('refuses a theme without a sketch block', () => {
  const {message} = run(`
    let message = '';
    try { buildSheet(themes.neubrutal, 'dark'); } catch (error) { message = error.message; }
    console.log(JSON.stringify({message}));
  `);
  assert.match(message, /no sketch block/);
});
