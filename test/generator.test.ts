// Generation: a seed is a citation. The same seed must replay the same
// compositions exactly, a different seed must make different decisions,
// and every composition — whatever the seed rolls — has to stay on the
// page, keep its text boxes apart, and sit on the extracted grid.

import { describe, expect, it } from 'vitest';

import {
  extractTokensFromLayout,
  extractTokensFromPixels,
  mergeTokens,
} from '../src/core/extract';
import { generateCompositions } from '../src/core/generator';
import { seededRandom } from '../src/core/rng';
import type { MeasuredBox } from '../src/core/extract';
import type { Composition, CompositionElement } from '../src/core/types';

type Box = MeasuredBox;
type Placed = Composition & {
  margin: number;
  spacingUnit: number;
  align: string;
  template: string;
  seedLabel: string;
  ink: { r: number; g: number; b: number };
  accent: { r: number; g: number; b: number };
};

/** Tokens compiled the honest way: pixels for colour, boxes for structure. */
function compiledTokens() {
  const side = 100;
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let colour = [242, 239, 233];
      if (x >= 10 && x < 70 && y >= 10 && y < 40) colour = [20, 20, 20];
      if (x >= 10 && x < 30 && y >= 60 && y < 80) colour = [217, 35, 35];
      pixels.set([...colour, 255], (y * side + x) * 4);
    }
  }
  const boxes: Box[] = [
    { kind: 'meta', x: 48, y: 48, w: 504, h: 16, size: 11, align: 'left' },
    { kind: 'rule', x: 48, y: 80, w: 504, h: 3 },
    { kind: 'headline', x: 48, y: 112, w: 504, h: 190, size: 84, align: 'left' },
    { kind: 'body', x: 48, y: 560, w: 312, h: 96, size: 16, align: 'left' },
    { kind: 'caption', x: 48, y: 720, w: 504, h: 16, size: 11, align: 'left' },
  ];
  return mergeTokens(
    extractTokensFromPixels(pixels, side, side),
    extractTokensFromLayout(boxes, { width: 600, height: 800 }),
  );
}

const tokens = compiledTokens();
const CONTENT = {
  headline: 'Form and field',
  body: 'Works on paper and steel. Twelve artists, one room.',
};
const TEXT_KINDS = new Set(['headline', 'title', 'body', 'caption', 'meta']);

const overlaps = (a: CompositionElement, b: CompositionElement): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function generate(seed: string, count: number): Placed[] {
  return generateCompositions(tokens, CONTENT, { seed, count }) as Placed[];
}

/** Compositions across many seeds: invariants hold for all of them. */
function sweep(seeds: string[], perSeed = 50): Placed[] {
  return seeds.flatMap((seed) => generate(seed, perSeed));
}

describe('seededRandom', () => {
  it('replays the same sequence for the same seed', () => {
    for (const seed of [1962, 'zurich-1962', 0]) {
      const a = seededRandom(seed);
      const b = seededRandom(seed);
      expect(Array.from({ length: 50 }, () => a())).toEqual(
        Array.from({ length: 50 }, () => b()),
      );
    }
  });

  it('stays in [0, 1) and differs across seeds', () => {
    const sequence = (seed: string) => {
      const next = seededRandom(seed);
      return Array.from({ length: 200 }, () => next());
    };
    for (const value of [...sequence('alpha'), ...sequence('beta')]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(sequence('alpha')).not.toEqual(sequence('beta'));
  });
});

describe('generateCompositions determinism', () => {
  it('is deterministic for the same seed, content and tokens', () => {
    expect(generate('zurich-1962', 12)).toEqual(generate('zurich-1962', 12));
    expect(generateCompositions(tokens, CONTENT, { seed: 7, count: 4 })).toEqual(
      generateCompositions(tokens, CONTENT, { seed: 7, count: 4 }),
    );
  });

  it('makes different decisions for a different seed', () => {
    const stripSeed = (compositions: Placed[]) =>
      compositions.map(({ seed: _seed, seedLabel: _seedLabel, ...rest }) => rest);
    // Not just the seed label: the compositions themselves differ.
    expect(stripSeed(generate('alpha', 12))).not.toEqual(stripSeed(generate('beta', 12)));
  });

  it('treats count as a prefix: asking for more never reshuffles the first ones', () => {
    expect(generate('prefix', 9).slice(0, 3)).toEqual(generate('prefix', 3));
  });

  it('respects count, including zero and a hundred', () => {
    expect(generate('count', 0)).toEqual([]);
    expect(generate('count', 1)).toHaveLength(1);
    expect(generate('count', 100)).toHaveLength(100);
  });
});

describe('generated compositions', () => {
  it('keeps every element inside the page, with real area', () => {
    for (const composition of sweep(['a', 'b', 'c'])) {
      expect(composition.width).toBe(600);
      expect(composition.height).toBe(800);
      expect(composition.elements.length).toBeGreaterThan(0);
      for (const element of composition.elements) {
        expect(element.w).toBeGreaterThan(0);
        expect(element.h).toBeGreaterThan(0);
        expect(element.x).toBeGreaterThanOrEqual(0);
        expect(element.y).toBeGreaterThanOrEqual(0);
        expect(element.x + element.w).toBeLessThanOrEqual(composition.width);
        expect(element.y + element.h).toBeLessThanOrEqual(composition.height);
      }
    }
  });

  it('honours a custom page size and still stays inside it', () => {
    const compositions = generateCompositions(tokens, CONTENT, {
      seed: 'small-page',
      count: 20,
      width: 420,
      height: 594,
    }) as Placed[];
    for (const composition of compositions) {
      expect(composition.width).toBe(420);
      expect(composition.height).toBe(594);
      for (const element of composition.elements) {
        expect(element.x + element.w).toBeLessThanOrEqual(420);
        expect(element.y + element.h).toBeLessThanOrEqual(594);
      }
    }
  });

  it('never overlaps two text boxes', () => {
    // Text may sit beside an image or above a rule, but two pieces of
    // type on top of each other is a broken composition.
    for (const composition of sweep(['a', 'b', 'c'])) {
      const text = composition.elements.filter((element) => TEXT_KINDS.has(element.kind));
      for (let i = 0; i < text.length; i += 1) {
        for (let j = i + 1; j < text.length; j += 1) {
          expect(
            overlaps(text[i], text[j]),
            `${text[i].kind} overlaps ${text[j].kind} (${composition.seedLabel})`,
          ).toBe(false);
        }
      }
    }
  });

  it('sits on the grid: margins, text starts and rows are spacing-unit multiples', () => {
    for (const composition of sweep(['a', 'b', 'c'])) {
      const unit = composition.spacingUnit;
      expect(unit).toBe(tokens.spacingUnit);
      expect(composition.margin % unit).toBe(0);
      for (const element of composition.elements) {
        expect(element.y % unit).toBe(0);
        if (TEXT_KINDS.has(element.kind)) {
          // Text anchors to the grid by its left edge, its right edge
          // (right-aligned copy ends on a unit multiple), or the page
          // centre — centred copy can land off the left-edge grid.
          const onGrid = element.x % unit === 0 || (element.x + element.w) % unit === 0;
          const centred =
            Math.abs(element.x + element.w / 2 - composition.width / 2) <= 1;
          expect(
            onGrid || centred,
            `${element.kind} at x=${element.x} w=${element.w}`,
          ).toBe(true);
        }
      }
    }
  });

  it('only uses colours from the extracted palette', () => {
    const palette = new Set(tokens.palette.map((c) => `${c.r},${c.g},${c.b}`));
    for (const composition of sweep(['colours'], 50)) {
      expect(
        palette.has(
          `${composition.background.r},${composition.background.g},${composition.background.b}`,
        ),
      ).toBe(true);
      for (const element of composition.elements) {
        expect(
          palette.has(`${element.color.r},${element.color.g},${element.color.b}`),
          `${element.kind} colour is not in the palette`,
        ).toBe(true);
      }
    }
  });

  it('carries the headline and body copy', () => {
    for (const composition of generate('copy', 24)) {
      const headline = composition.elements.find(
        (element) => element.kind === 'headline',
      );
      expect(headline?.text).toBe('FORM AND FIELD');
      expect(headline?.fontSize).toBeGreaterThan(0);
      // The body copy is on the page (some templates set the meta line
      // in a body-sized block too, so search the copy, not the kind).
      expect(
        composition.elements.some((element) =>
          element.text?.includes('Works on paper and steel'),
        ),
      ).toBe(true);
    }
  });

  it('explores more than one template over a hundred compositions', () => {
    const compositions = generate('variety', 100);
    expect(new Set(compositions.map((c) => c.template)).size).toBeGreaterThan(1);
    // Each composition is individually citable by seed.
    expect(new Set(compositions.map((c) => c.seedLabel)).size).toBe(100);
  });
});
