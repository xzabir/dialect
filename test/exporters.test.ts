// Exporters: tokens out as CSS variables, a Tailwind theme and Figma
// variables; compositions out as standalone SVG. Every format has to
// carry the extracted tokens — and none of them may let poster text
// break out of its markup.

import { describe, expect, it } from 'vitest';

import {
  extractTokensFromLayout,
  extractTokensFromPixels,
  mergeTokens,
} from '../src/core/extract';
import { generateCompositions } from '../src/core/generator';
import type { MeasuredBox } from '../src/core/extract';
import type { Composition } from '../src/core/types';
import { exportCSSVariables } from '../src/exporters/css';
import { exportFigmaTokens } from '../src/exporters/figma';
import { exportSVG } from '../src/exporters/svg';
import { exportTailwind } from '../src/exporters/tailwind';

type Box = MeasuredBox;

/** Tokens compiled from synthetic pixels and measured boxes. */
function compiledTokens() {
  const side = 100;
  const pixels = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let colour = [242, 239, 233]; // #f2efe9 paper, 78%
      if (x >= 10 && x < 70 && y >= 10 && y < 40) colour = [20, 20, 20]; // #141414 ink
      if (x >= 10 && x < 30 && y >= 60 && y < 80) colour = [217, 35, 35]; // #d92323 accent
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
const PALETTE_HEX = ['#f2efe9', '#141414', '#d92323'];

function composition(headline = 'Form & <Field>', body = 'Works on paper.') {
  const [first] = generateCompositions(
    tokens,
    { headline, body },
    { seed: 'export-test', count: 1 },
  );
  return first as Composition;
}

describe('exportCSSVariables', () => {
  it('emits the palette and roles as custom properties', () => {
    const css = exportCSSVariables(tokens);
    expect(css).toContain(':root {');
    PALETTE_HEX.forEach((hex, i) => {
      expect(css).toContain(`--color-${i + 1}: ${hex};`);
    });
    expect(css).toContain('--color-background: #f2efe9;');
    expect(css).toContain('--color-ink: #141414;');
    expect(css).toContain('--color-accent: #d92323;');
  });

  it('emits spacing, margin and type tokens with units where they belong', () => {
    const css = exportCSSVariables(tokens);
    expect(css).toContain(`--spacing-unit: ${tokens.spacingUnit}px;`);
    expect(css).toContain(`--margin-ratio: ${tokens.marginRatio};`);
    tokens.typeScale.forEach((size, i) => {
      expect(css).toContain(`--font-size-${i + 1}: ${size}px;`);
    });
    expect(css).not.toContain('undefined');
    expect(css).not.toContain('NaN');
    expect(css).not.toContain('[object');
  });

  it('is deterministic and keeps palette order', () => {
    expect(exportCSSVariables(tokens)).toBe(exportCSSVariables(tokens));
    const css = exportCSSVariables(tokens);
    const positions = PALETTE_HEX.map((hex) => css.indexOf(hex));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe('exportFigmaTokens', () => {
  it('produces parseable JSON with typed colour tokens', () => {
    const parsed = JSON.parse(exportFigmaTokens(tokens));
    expect(parsed.color.background).toEqual({ $type: 'color', $value: '#f2efe9' });
    expect(parsed.color.ink.$value).toBe('#141414');
    expect(parsed.color.accent.$value).toBe('#d92323');
    const text = exportFigmaTokens(tokens);
    for (const hex of PALETTE_HEX) expect(text).toContain(hex);
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('[object');
  });
});

describe('exportTailwind', () => {
  it('carries the palette into a theme extension', () => {
    const theme = exportTailwind(tokens);
    expect(theme).toContain('export default');
    expect(theme).toContain('colors:');
    for (const hex of PALETTE_HEX) expect(theme).toContain(hex);
    expect(theme).toContain('background: "#f2efe9"');
    expect(theme).toContain('accent: "#d92323"');
    expect(theme).not.toContain('undefined');
    expect(theme).not.toContain('[object');
  });
});

describe('token JSON', () => {
  it('round-trips through JSON without losing a token', () => {
    expect(JSON.parse(JSON.stringify(tokens))).toEqual(tokens);
  });
});

describe('exportSVG', () => {
  it('produces a standalone SVG in the 600x800 composition space', () => {
    const svg = exportSVG(composition());
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 600 800"');
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('<rect width="600" height="800" fill="#f2efe9"/>');
  });

  it('escapes text so a headline cannot break out of the markup', () => {
    const svg = exportSVG(
      composition('A & <B>', 'Safe <script>alert(1)</script> & sound.'),
    );
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&lt;B&gt;');
    expect(svg).not.toContain('<B>');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
  });

  it('escapes quotes in copy', () => {
    const svg = exportSVG(composition('Say "hi" & go', 'Quoted "body" copy.'));
    expect(svg).toContain('&quot;HI&quot;');
    expect(svg).not.toContain('"HI"');
  });

  it('exports generated compositions deterministically, seed by seed', () => {
    const options = { seed: 'zurich-1962', count: 6 };
    const content = { headline: 'Signal', body: 'Printed in the gallery.' };
    const first = generateCompositions(tokens, content, options).map((c) => exportSVG(c));
    const replay = generateCompositions(tokens, content, options).map((c) =>
      exportSVG(c),
    );
    expect(replay).toEqual(first);
    const other = generateCompositions(tokens, content, {
      seed: 'basel-1957',
      count: 6,
    }).map((c) => exportSVG(c));
    expect(other).not.toEqual(first);
    for (const svg of first) {
      expect(svg).toContain('viewBox="0 0 600 800"');
      expect(PALETTE_HEX.some((hex) => svg.includes(hex))).toBe(true);
    }
  });
});
