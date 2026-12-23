// How fast can a grammar think? Extraction runs once per corpus;
// generation runs every time someone asks for another wall of variants,
// so that is the number to watch. The headline bench generates a
// hundred compositions per iteration — a big wall, not a typical one.

import { bench, describe } from 'vitest';

import {
  extractTokensFromLayout,
  extractTokensFromPixels,
  mergeTokens,
} from '../src/core/extract';
import { generateCompositions } from '../src/core/generator';
import type { MeasuredBox } from '../src/core/extract';
import { exportCSSVariables } from '../src/exporters/css';
import { exportSVG } from '../src/exporters/svg';

type Box = MeasuredBox;

const BOXES: Box[] = [
  { kind: 'meta', x: 48, y: 48, w: 504, h: 16, size: 11, align: 'left' },
  { kind: 'rule', x: 48, y: 80, w: 504, h: 3 },
  { kind: 'headline', x: 48, y: 112, w: 504, h: 190, size: 84, align: 'left' },
  { kind: 'body', x: 48, y: 560, w: 312, h: 96, size: 16, align: 'left' },
  { kind: 'caption', x: 48, y: 720, w: 504, h: 16, size: 11, align: 'left' },
];

/** A 100x100 poster in pixels: paper ground, ink block, red accent. */
function posterPixels(side = 100): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let colour = [242, 239, 233];
      if (x >= 10 && x < 70 && y >= 10 && y < 40) colour = [20, 20, 20];
      if (x >= 10 && x < 30 && y >= 60 && y < 80) colour = [217, 35, 35];
      pixels.set([...colour, 255], (y * side + x) * 4);
    }
  }
  return pixels;
}

const pixels = posterPixels();
const tokens = mergeTokens(
  extractTokensFromPixels(pixels, 100, 100),
  extractTokensFromLayout(BOXES, { width: 600, height: 800 }),
);
const CONTENT = {
  headline: 'Form and field',
  body: 'Works on paper, steel and projected light. Twelve artists, one room.',
};

// A fresh seed per iteration, so the bench measures new decisions each
// time rather than replaying one memorised wall.
let wall = 0;

describe('dialect', () => {
  bench('generate 100 compositions', () => {
    wall += 1;
    const compositions = generateCompositions(tokens, CONTENT, {
      seed: `bench-wall-${wall}`,
      count: 100,
    });
    if (compositions.length !== 100) {
      throw new Error(`expected 100 compositions, got ${compositions.length}`);
    }
  });

  bench('generate 12 compositions (one wall)', () => {
    wall += 1;
    generateCompositions(tokens, CONTENT, { seed: `bench-wall-${wall}`, count: 12 });
  });

  bench('extract tokens from pixels and layout boxes', () => {
    mergeTokens(
      extractTokensFromPixels(pixels, 100, 100),
      extractTokensFromLayout(BOXES, { width: 600, height: 800 }),
    );
  });

  bench('export 12 compositions to SVG plus CSS tokens', () => {
    wall += 1;
    const compositions = generateCompositions(tokens, CONTENT, {
      seed: `bench-wall-${wall}`,
      count: 12,
    });
    for (const composition of compositions) exportSVG(composition);
    exportCSSVariables(tokens);
  });
});
