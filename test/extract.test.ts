// Extraction, checked against ground truth we construct ourselves:
// synthetic pixel fields with known colour proportions, and measured
// layout boxes whose spacing, alignment and type ratios are exact by
// construction. If the compiler recovers those numbers, it is reading
// the work rather than guessing near it.

import { describe, expect, it } from 'vitest';

import {
  extractTokensFromCorpus,
  extractTokensFromLayout,
  extractTokensFromPixels,
  mergeTokens,
} from '../src/core/extract';
import { SAMPLE_POSTERS, renderSamplePixels } from '../src/core/samples';
import type { MeasuredBox } from '../src/core/extract';
import type { RGB } from '../src/core/types';

const PAPER: RGB = { r: 242, g: 239, b: 233 };
const INK: RGB = { r: 20, g: 20, b: 20 };
const RED: RGB = { r: 217, g: 35, b: 35 };

type Box = MeasuredBox;

/** RGBA field where each colour covers exactly its share of the pixels. */
function pixelField(shares: [RGB, number][], side = 100): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(side * side * 4);
  let index = 0;
  for (const [colour, share] of shares) {
    const count = Math.round(side * side * share);
    for (let i = 0; i < count; i += 1) {
      pixels.set([colour.r, colour.g, colour.b, 255], index * 4);
      index += 1;
    }
  }
  expect(index).toBe(side * side);
  return pixels;
}

/** A little poster in pixels: paper ground, ink block, red accent. */
function posterPixels(side = 100): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let colour = PAPER;
      if (x >= 10 && x < 70 && y >= 10 && y < 40) colour = INK; // 18% of the field
      if (x >= 10 && x < 30 && y >= 60 && y < 80) colour = RED; // 4%
      pixels.set([colour.r, colour.g, colour.b, 255], (y * side + x) * 4);
    }
  }
  return pixels;
}

/** Measured boxes from one left-aligned poster on a 600x800 page. */
const POSTER_BOXES: Box[] = [
  { kind: 'meta', x: 48, y: 48, w: 504, h: 16, size: 11, align: 'left' },
  { kind: 'rule', x: 48, y: 80, w: 504, h: 3 },
  { kind: 'headline', x: 48, y: 112, w: 504, h: 190, size: 84, align: 'left' },
  { kind: 'body', x: 48, y: 560, w: 312, h: 96, size: 16, align: 'left' },
  { kind: 'caption', x: 48, y: 720, w: 504, h: 16, size: 11, align: 'left' },
];

describe('extractTokensFromPixels: synthetic pixels, known palette', () => {
  it('recovers the palette in coverage order, with its weights', () => {
    // 70% paper, 20% ink, 10% signal red — by construction.
    const tokens = extractTokensFromPixels(
      pixelField([
        [PAPER, 0.7],
        [INK, 0.2],
        [RED, 0.1],
      ]),
      100,
      100,
    );
    expect(tokens.palette).toEqual([PAPER, INK, RED]);
    const weights = (tokens as unknown as { paletteWeights: number[] }).paletteWeights;
    expect(weights[0]).toBeCloseTo(0.7, 2);
    expect(weights[1]).toBeCloseTo(0.2, 2);
    expect(weights[2]).toBeCloseTo(0.1, 2);
    expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 2);
  });

  it('assigns colour roles: ground, ink, and the colour that argues', () => {
    const tokens = extractTokensFromPixels(posterPixels(), 100, 100);
    expect(tokens.palette).toEqual([PAPER, INK, RED]);
    expect(tokens.background).toEqual(PAPER);
    expect(tokens.ink).toEqual(INK);
    // Red covers only 4% but is the accent: saturation, not area.
    expect(tokens.accent).toEqual(RED);
  });

  it('reads an inverted poster as inverted, not as a light one', () => {
    const tokens = extractTokensFromPixels(
      pixelField([
        [INK, 0.75],
        [PAPER, 0.15],
        [RED, 0.1],
      ]),
      100,
      100,
    );
    expect(tokens.background).toEqual(INK);
    expect(tokens.ink).toEqual(PAPER);
    expect(tokens.accent).toEqual(RED);
  });

  it('reports ink as accent for a monochrome piece', () => {
    const tokens = extractTokensFromPixels(
      pixelField(
        [
          [{ r: 250, g: 250, b: 250 }, 0.8],
          [{ r: 10, g: 10, b: 10 }, 0.2],
        ],
        50,
      ),
      50,
      50,
    );
    expect(tokens.palette).toHaveLength(2);
    expect(tokens.accent).toEqual(tokens.ink);
  });

  it('ignores fully transparent pixels', () => {
    const side = 20;
    const pixels = new Uint8ClampedArray(side * side * 4);
    for (let i = 0; i < side * side; i += 1) {
      // Half the field is transparent black; it must not enter the palette.
      if (i % 2 === 0) pixels.set([PAPER.r, PAPER.g, PAPER.b, 255], i * 4);
      else pixels.set([0, 0, 0, 0], i * 4);
    }
    const tokens = extractTokensFromPixels(pixels, side, side);
    expect(tokens.palette).toEqual([PAPER]);
    expect(tokens.background).toEqual(PAPER);
  });

  it('accepts RGB buffers as well as RGBA', () => {
    const rgba = pixelField([
      [PAPER, 0.7],
      [INK, 0.2],
      [RED, 0.1],
    ]);
    const rgb = new Uint8Array(100 * 100 * 3);
    for (let i = 0; i < 100 * 100; i += 1) {
      rgb.set([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], i * 3);
    }
    expect(extractTokensFromPixels(rgb, 100, 100).palette).toEqual([PAPER, INK, RED]);
  });

  it('measures grain: flat work near zero, noise far from it', () => {
    const flat = extractTokensFromPixels(pixelField([[PAPER, 1]]), 100, 100);
    expect(flat.texture).toBe(0);

    const side = 100;
    const noisy = new Uint8ClampedArray(side * side * 4);
    let state = 1;
    const random = () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    for (let i = 0; i < side * side; i += 1) {
      const value = 200 + Math.floor(random() * 55);
      noisy.set([value, value, value, 255], i * 4);
    }
    expect(extractTokensFromPixels(noisy, side, side).texture).toBeGreaterThan(0.4);
  });

  it('is deterministic and does not mutate the pixels', () => {
    const pixels = posterPixels();
    const snapshot = new Uint8ClampedArray(pixels);
    expect(extractTokensFromPixels(pixels, 100, 100)).toEqual(
      extractTokensFromPixels(pixels, 100, 100),
    );
    expect(pixels).toEqual(snapshot);
  });
});

describe('extractTokensFromLayout: known boxes, known rhythm', () => {
  it('recovers margin ratio, alignment and spacing unit', () => {
    const tokens = extractTokensFromLayout(POSTER_BOXES, { width: 600, height: 800 });
    // Text keeps 48px from both edges of a 600px page.
    expect(tokens.marginRatio).toBe(0.08);
    expect(tokens.alignment).toBe('left');
    // Every margin and gap in the fixture is a multiple of 8.
    expect(tokens.spacingUnit).toBe(8);
    expect(48 % (tokens.spacingUnit as number)).toBe(0);
  });

  it('recovers an exact type scale from role sizes', () => {
    // caption 8 -> body 12 -> subtitle 18 -> title 40.5 is a ratio of
    // exactly 1.5 at every measured step (title counts two steps up).
    const boxes: Box[] = [
      { kind: 'caption', x: 48, y: 48, w: 300, h: 16, size: 8, align: 'left' },
      { kind: 'body', x: 48, y: 96, w: 300, h: 48, size: 12, align: 'left' },
      { kind: 'subtitle', x: 48, y: 176, w: 300, h: 32, size: 18, align: 'left' },
      { kind: 'headline', x: 48, y: 240, w: 504, h: 96, size: 40.5, align: 'left' },
    ];
    const tokens = extractTokensFromLayout(boxes, { width: 600, height: 800 });
    expect(tokens.typeScale).toEqual([8, 12, 18, 27, 41, 61]);
    const detail = (
      tokens as unknown as { typeScaleDetail: { base: number; ratio: number } }
    ).typeScaleDetail;
    expect(detail.base).toBe(12);
    expect(detail.ratio).toBe(1.5);
  });

  it('reads a centred layout as centred, with its wider margin', () => {
    const boxes: Box[] = [
      { kind: 'caption', x: 144, y: 96, w: 312, h: 16, size: 11, align: 'center' },
      { kind: 'headline', x: 144, y: 288, w: 312, h: 140, size: 56, align: 'center' },
      { kind: 'body', x: 144, y: 512, w: 312, h: 72, size: 16, align: 'center' },
    ];
    const tokens = extractTokensFromLayout(boxes, { width: 600, height: 800 });
    expect(tokens.alignment).toBe('center');
    expect(tokens.marginRatio).toBe(0.24); // 144 / 600
    expect(tokens.typeScale).toContain(16);
    const sizes = tokens.typeScale as number[];
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  it('counts block kinds and reads the rule weight', () => {
    const tokens = extractTokensFromLayout(POSTER_BOXES, {
      width: 600,
      height: 800,
    }) as unknown as {
      blockKinds: Record<string, number>;
      ruleWeight: number;
      columns: number;
    };
    expect(tokens.ruleWeight).toBe(3);
    expect(Object.values(tokens.blockKinds).reduce((sum, w) => sum + w, 0)).toBeCloseTo(
      1,
      2,
    );
    expect([2, 3, 4, 6, 8, 12]).toContain(tokens.columns);
  });

  it('returns nothing for no boxes, and ignores degenerate ones', () => {
    expect(extractTokensFromLayout([], { width: 600, height: 800 })).toEqual({});
    const tokens = extractTokensFromLayout(
      [
        { kind: 'body', x: 48, y: 48, w: 0, h: 40 },
        { kind: 'body', x: Number.NaN, y: 48, w: 100, h: 40 },
        ...POSTER_BOXES,
      ],
      { width: 600, height: 800 },
    );
    expect(tokens.marginRatio).toBe(0.08);
  });

  it('is deterministic and does not mutate the boxes', () => {
    const boxes = structuredClone(POSTER_BOXES);
    const snapshot = structuredClone(boxes);
    expect(extractTokensFromLayout(boxes, { width: 600, height: 800 })).toEqual(
      extractTokensFromLayout(boxes, { width: 600, height: 800 }),
    );
    expect(boxes).toEqual(snapshot);
  });
});

describe('mergeTokens', () => {
  it('combines a pixel reading with a layout reading into one system', () => {
    const fromPixels = extractTokensFromPixels(posterPixels(), 100, 100);
    const fromLayout = extractTokensFromLayout(POSTER_BOXES, { width: 600, height: 800 });
    const tokens = mergeTokens(fromPixels, fromLayout);
    // Colour evidence survives from the pixels...
    expect(tokens.palette).toEqual([PAPER, INK, RED]);
    expect(tokens.accent).toEqual(RED);
    // ...and structure from the boxes.
    expect(tokens.marginRatio).toBe(0.08);
    expect(tokens.spacingUnit).toBe(8);
    expect(tokens.alignment).toBe('left');
  });

  it('fills holes with neutral defaults', () => {
    const tokens = mergeTokens({});
    expect(tokens.palette.length).toBeGreaterThanOrEqual(3);
    expect(tokens.spacingUnit).toBeGreaterThan(0);
    expect(tokens.typeScale.length).toBeGreaterThan(1);
    expect(tokens.marginRatio).toBeGreaterThan(0);
    expect(tokens.marginRatio).toBeLessThan(0.5);
  });
});

describe('extractTokensFromCorpus: the sample set, compiled whole', () => {
  it('pools colour, medians structure, and keeps pairings per piece', () => {
    const sources = SAMPLE_POSTERS.map((poster) => {
      const rendered = renderSamplePixels(poster);
      return {
        pixels: rendered.pixels,
        width: rendered.width,
        height: rendered.height,
        boxes: poster.blocks,
        page: { width: poster.width, height: poster.height },
      };
    });
    const tokens = extractTokensFromCorpus(sources);
    const detail = tokens as typeof tokens & {
      pairs: { background: string; foreground: string; accent: string }[];
      sourceCount: number;
    };

    expect(detail.sourceCount).toBe(6);
    expect(tokens.spacingUnit).toBe(8);
    expect(tokens.marginRatio).toBeCloseTo(0.08, 2);
    expect(tokens.gridColumns).toBe(6);
    expect(tokens.alignment).toBe('left');
    expect(tokens.typeScale).toHaveLength(6);
    // Paper ground, ink, signal red — the pooled palette by area.
    expect(tokens.background).toEqual({ r: 242, g: 239, b: 233 });
    expect(tokens.accent).toEqual({ r: 217, g: 35, b: 35 });
    // Inversions survive as pairings: red is the ground exactly once.
    expect(detail.pairs.filter((pair) => pair.background === '#d92323')).toHaveLength(1);
    expect(detail.pairs.length).toBeGreaterThanOrEqual(3);
    // Deterministic: same corpus, same tokens.
    expect(extractTokensFromCorpus(sources)).toEqual(tokens);
  });

  it('a boxes-only corpus still compiles, with neutral colour', () => {
    const tokens = extractTokensFromCorpus([
      { boxes: POSTER_BOXES, page: { width: 600, height: 800 } },
    ]);
    expect(tokens.spacingUnit).toBeGreaterThan(0);
    expect(tokens.palette.length).toBeGreaterThan(0);
  });
});
