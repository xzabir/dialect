/**
 * Dialect, end to end: extract -> generate -> export.
 *
 * Run with a TypeScript-aware runtime, e.g. `npx tsx examples/basic.ts`.
 * The library itself is dependency-free ES modules; this file is a sketch,
 * not a build step.
 */

import {
  SAMPLE_POSTERS,
  exportCSSVariables,
  exportSVG,
  extractTokensFromCorpus,
  generateCompositions,
  renderSamplePixels,
  rgbToHex,
} from '../src/index';

// 1. Extract ---------------------------------------------------------------
// The built-in sample corpus: six posters from one imaginary exhibition
// series. Each source carries pixels (colour, texture) and measured boxes
// (spacing, type, alignment, margins). Your own corpus is the same call —
// image pixels from a canvas, boxes measured by hand or by your tooling.
// Three to ten pieces. One poster is an anecdote.

const tokens = extractTokensFromCorpus(
  SAMPLE_POSTERS.map((poster) => {
    const rendered = renderSamplePixels(poster);
    return {
      pixels: rendered.pixels,
      width: rendered.width,
      height: rendered.height,
      boxes: poster.blocks,
      page: { width: poster.width, height: poster.height },
    };
  }),
);

console.log('palette     ', tokens.palette.map(rgbToHex).join('  '));
console.log('background  ', rgbToHex(tokens.background));
console.log('ink         ', rgbToHex(tokens.ink));
console.log('accent      ', rgbToHex(tokens.accent));
console.log('spacing unit', `${tokens.spacingUnit}px`);
console.log('margin ratio', tokens.marginRatio);
console.log('type scale  ', tokens.typeScale.join(', '));
console.log('alignment   ', tokens.alignment);
console.log('grid        ', `${tokens.gridColumns} columns`);

// 2. Generate --------------------------------------------------------------
// Same tokens, same seed, same twelve compositions. Always. The seed is a
// citation: put it in a filename and anyone reproduces the exact poster.

const compositions = generateCompositions(
  tokens,
  {
    headline: 'Spring Open',
    body: 'New commissions, open studios and one very long table.',
  },
  { seed: 'zurich-1962', count: 12 },
);

console.log('generated   ', compositions.length, 'compositions');
console.log('first       ', compositions[0]?.elements.length, 'elements');

// 3. Export ----------------------------------------------------------------
// Tokens become CSS custom properties; a composition becomes standalone
// SVG. Tailwind and Figma formats live alongside: exportTailwind,
// exportFigmaTokens.

console.log('\n' + exportCSSVariables(tokens).split('\n').slice(0, 14).join('\n'));
console.log('\n' + exportSVG(compositions[0]!).split('\n').slice(0, 4).join('\n'));
