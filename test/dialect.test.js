import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractSystem, generateLayouts, seededRandom } from '../src/dialect.js';

// Three measured pieces from one imaginary identity: off-white ground,
// black ink, a red that only ever shows up as an accent, everything
// starting at the same left margin.
const posters = [
  {
    id: 'exhibition-a',
    width: 600,
    height: 800,
    background: '#f4f1ea',
    foreground: '#111111',
    accent: '#d92b1f',
    margin: 48,
    spacing: 24,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 84, subtitle: 28, body: 16, caption: 11 },
    blocks: [
      { kind: 'title', x: 48, y: 64, w: 420, h: 180, text: 'FORM', size: 84 },
      { kind: 'body', x: 48, y: 300, w: 300, h: 96, text: 'Works on paper.', size: 16 },
      { kind: 'accent', x: 48, y: 640, w: 96, h: 16 },
    ],
  },
  {
    id: 'exhibition-b',
    width: 600,
    height: 800,
    background: '#f4f1ea',
    foreground: '#111111',
    accent: '#d92b1f',
    margin: 48,
    spacing: 16,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 72, subtitle: 26, body: 16, caption: 11 },
    blocks: [
      { kind: 'title', x: 48, y: 72, w: 380, h: 160, text: 'FIELD', size: 72 },
      { kind: 'body', x: 48, y: 280, w: 280, h: 96, text: 'Twelve artists.', size: 16 },
      { kind: 'caption', x: 48, y: 720, w: 300, h: 16, text: 'OPEN DAILY', size: 11 },
    ],
  },
  {
    id: 'programme-c',
    width: 600,
    height: 800,
    background: '#111111',
    foreground: '#f4f1ea',
    accent: '#d92b1f',
    margin: 40,
    spacing: 24,
    columns: 4,
    align: 'left',
    ruleWeight: 2,
    type: { title: 64, subtitle: 24, body: 15, caption: 11 },
    blocks: [
      { kind: 'title', x: 40, y: 240, w: 460, h: 140, text: 'NIGHT', size: 64 },
      { kind: 'body', x: 40, y: 430, w: 320, h: 80, text: 'Late opening.', size: 15 },
    ],
  },
];

test('seededRandom replays the same sequence for the same seed', () => {
  for (const seed of [1962, 'zurich', 0]) {
    const a = seededRandom(seed);
    const b = seededRandom(seed);
    assert.deepEqual(
      Array.from({ length: 20 }, () => a()),
      Array.from({ length: 20 }, () => b()),
    );
  }
});

test('seededRandom stays in [0, 1) and differs across seeds', () => {
  const a = seededRandom(1);
  const b = seededRandom(2);
  const seqA = Array.from({ length: 100 }, () => a());
  const seqB = Array.from({ length: 100 }, () => b());
  for (const value of [...seqA, ...seqB]) {
    assert.ok(value >= 0 && value < 1, `value ${value} outside [0, 1)`);
  }
  assert.notDeepEqual(seqA, seqB);
});

test('extractSystem is deterministic and does not mutate its posters', () => {
  const snapshot = structuredClone(posters);
  assert.deepEqual(extractSystem(posters), extractSystem(posters));
  assert.deepEqual(posters, snapshot);
});

test('extractSystem recovers the palette, deduplicated and ordered by use', () => {
  const system = extractSystem(posters);

  // Three colours in play across the corpus, however often each recurs.
  assert.deepEqual([...system.palette].sort(), ['#111111', '#d92b1f', '#f4f1ea']);
  // Backgrounds cover the most area, so the ground leads the palette and
  // the accent — present everywhere, covering little — comes last.
  assert.equal(system.palette[0], '#f4f1ea');
  assert.equal(system.palette.at(-1), '#d92b1f');

  // The combinations actually used survive as pairs, including the one
  // inverted poster. A palette alone would lose that.
  assert.ok(
    system.pairs.some(
      (pair) =>
        pair.background === '#111111' &&
        pair.foreground === '#f4f1ea' &&
        pair.accent === '#d92b1f',
    ),
    'the inverted colour pairing should be preserved',
  );
  assert.equal(system.sourceCount, posters.length);
});

test('extractSystem finds the spacing, margin, type, and alignment habits', () => {
  const system = extractSystem(posters);

  assert.ok(system.spacingUnit > 0, 'a spacing unit should be extracted');
  // Margins of 48, 48, 40 on a 600-wide page: the ratio sits near 0.08,
  // so it can be reapplied at any size.
  assert.ok(system.marginRatio > 0.05 && system.marginRatio < 0.1);
  assert.equal(system.alignment.dominant, 'left');
  assert.ok(system.alignment.weights.left > 0.9);

  // Body text is 16, 16, 15 — the base of the scale is the median, and the
  // scale steps upward from there.
  assert.equal(system.typeScale.base, 16);
  assert.ok(system.typeScale.ratio > 1);
  const { sizes } = system.typeScale;
  assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b));
  assert.ok(sizes.includes(16));
});

test('extractSystem compiles its built-in sample set by default', () => {
  const system = extractSystem();
  assert.ok(system.palette.length >= 3);
  assert.ok(system.sourceCount > 0);
});

test('generateLayouts is deterministic for a given seed', () => {
  const system = extractSystem(posters);
  const options = { count: 6, seed: 'form-and-field', headline: 'New work' };
  assert.deepEqual(generateLayouts(system, options), generateLayouts(system, options));
});

test('generateLayouts makes different choices for a different seed', () => {
  const system = extractSystem(posters);
  const a = generateLayouts(system, { count: 8, seed: 'alpha' });
  const b = generateLayouts(system, { count: 8, seed: 'beta' });
  assert.notDeepEqual(a, b);
});

test('generateLayouts respects count and works with defaults', () => {
  const system = extractSystem(posters);
  assert.equal(generateLayouts(system, { count: 5, seed: 7 }).length, 5);
  assert.equal(generateLayouts(system, { count: 1, seed: 7 }).length, 1);
  assert.ok(generateLayouts(system).length >= 1);
});

test('every generated block sits inside the page', () => {
  const system = extractSystem(posters);

  for (const seed of [0, 1, 'zurich', 'basel', 2026]) {
    const layouts = generateLayouts(system, { count: 12, seed, headline: 'Signal' });
    for (const layout of layouts) {
      assert.ok(layout.blocks.length > 0, 'a layout with no blocks is just paper');
      for (const block of layout.blocks) {
        assert.ok(block.w > 0 && block.h > 0, `${block.kind} block has no area`);
        assert.ok(block.x >= 0, `${block.kind} starts off-page at x=${block.x}`);
        assert.ok(block.y >= 0, `${block.kind} starts off-page at y=${block.y}`);
        assert.ok(
          block.x + block.w <= layout.width,
          `${block.kind} overflows right edge: ${block.x} + ${block.w} > ${layout.width}`,
        );
        assert.ok(
          block.y + block.h <= layout.height,
          `${block.kind} overflows bottom edge: ${block.y} + ${block.h} > ${layout.height}`,
        );
      }
    }
  }
});

test('generated layouts use the system colours and carry the headline', () => {
  const system = extractSystem(posters);
  const palette = new Set(system.palette);
  const layouts = generateLayouts(system, {
    count: 8,
    seed: 'closing-week',
    headline: 'Closing week',
    body: 'Everything comes down on Sunday.',
  });

  for (const layout of layouts) {
    for (const colour of [layout.background, layout.foreground, layout.accent]) {
      assert.ok(palette.has(colour), `generated colour ${colour} is not in the system`);
    }
    const title = layout.blocks.find((block) => block.kind === 'title');
    assert.ok(title, 'each layout should have a title block');
    assert.equal(title.text, 'CLOSING WEEK');
  }
});
