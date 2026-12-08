import assert from 'node:assert/strict';
import {test} from 'node:test';
import {classify, convertA, scanRects} from './list-rects.mjs';

const SAMPLE = `
const a = (
  <Rect
    width={10}
    fill={tintedSurface(colors.cyan)}
    radius={radius(20)}
    {...boxStyle(colors.cyan, 6, 3)}
  >
    <Rect width={4} height={4} fill={colors.ink} />
    <Txt text="a > b" />
  </Rect>
);
const b = <Rect width={3} stroke={colors.border} lineWidth={2} />;
const c = <Rect fill={colors.dim} width={2} />;
const d = <Rect layout direction="row" />;
`;

test('classifies by what the whole opening tag carries', () => {
  assert.deepEqual(
    scanRects(SAMPLE).map(rect => rect.category),
    ['A', 'C', 'B', 'C', 'D'],
  );
  assert.equal(classify('<Rect {...boxStyle(x)} />'), 'A');
});

test('reads tags whose props span many lines and contain > inside strings or braces', () => {
  const [first] = scanRects(`<Rect text={a > b ? 'x>y' : "z"} fill={tintedSurface(c)}>child</Rect>`);
  assert.equal(first.category, 'A');
  assert.ok(first.closeStart > first.tagEnd);
});

test('converts only category A, opening and closing tags, leaving nested rects alone', () => {
  const {source, count} = convertA(SAMPLE);
  assert.equal(count, 1);
  assert.match(source, /<Box\s/);
  assert.match(source, /<\/Box>/);
  assert.match(source, /<Rect width=\{4\}/);
  assert.equal((source.match(/<Rect/g) ?? []).length, 4);
  assert.ok(!source.includes('</Rect>'));
});
