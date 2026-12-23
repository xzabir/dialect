// Sample material, in code, so the playground works offline.
//
// Six posters from one imaginary exhibition series. They share margins, a
// spacing rhythm, and a type scale, but no two use them the same way —
// which is exactly the gap a design system lives in. Each poster carries
// its colours by role and its measured blocks, so the same set feeds
// layout extraction, pixel extraction (via renderSamplePixels), and the
// generator without a single network fetch.

import type { RGB } from './types';
import { hashSeed } from './rng';

/** A measured block in a sample poster, with the richer kind vocabulary
 *  (meta, caption, accent) that extraction understands. */
export interface SampleBlock {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  size?: number;
  align?: 'left' | 'center' | 'right';
  shape?: string;
  pattern?: string;
}

export interface SamplePoster {
  id: string;
  name: string;
  width: number;
  height: number;
  background: string;
  foreground: string;
  accent: string;
  margin: number;
  spacing: number;
  columns: number;
  align: 'left' | 'center' | 'right';
  ruleWeight: number;
  type: { title: number; subtitle: number; body: number; caption: number };
  blocks: SampleBlock[];
}

export const SAMPLE_POSTERS: SamplePoster[] = [
  {
    id: 'form-and-field',
    name: 'Form & Field',
    width: 600,
    height: 800,
    background: '#f2efe9',
    foreground: '#141414',
    accent: '#d92323',
    margin: 48,
    spacing: 24,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 84, subtitle: 28, body: 16, caption: 11 },
    blocks: [
      {
        kind: 'meta',
        x: 48,
        y: 48,
        w: 504,
        h: 16,
        text: 'EXHIBITION 01 — HALL A',
        size: 11,
        align: 'left',
      },
      { kind: 'rule', x: 48, y: 80, w: 504, h: 3 },
      {
        kind: 'title',
        x: 48,
        y: 112,
        w: 504,
        h: 190,
        text: 'FORM\n& FIELD',
        size: 84,
        align: 'left',
      },
      { kind: 'accent', x: 48, y: 336, w: 96, h: 96 },
      {
        kind: 'body',
        x: 48,
        y: 560,
        w: 312,
        h: 96,
        text: 'Works on paper, steel and projected light. Twelve artists, one room, no plinths.',
        size: 16,
        align: 'left',
      },
      {
        kind: 'caption',
        x: 48,
        y: 720,
        w: 504,
        h: 16,
        text: '04.10 — 18.11 · OPEN DAILY 10–18',
        size: 11,
        align: 'left',
      },
    ],
  },
  {
    id: 'night-programme',
    name: 'Night Programme',
    width: 600,
    height: 800,
    background: '#141414',
    foreground: '#f2efe9',
    accent: '#d92323',
    margin: 40,
    spacing: 16,
    columns: 4,
    align: 'left',
    ruleWeight: 2,
    type: { title: 64, subtitle: 24, body: 15, caption: 11 },
    blocks: [
      {
        kind: 'caption',
        x: 40,
        y: 40,
        w: 520,
        h: 16,
        text: 'LATE OPENING — FRIDAYS',
        size: 11,
        align: 'left',
      },
      {
        kind: 'title',
        x: 40,
        y: 240,
        w: 520,
        h: 150,
        text: 'NIGHT\nPROGRAMME',
        size: 64,
        align: 'left',
      },
      { kind: 'rule', x: 40, y: 416, w: 160, h: 2 },
      {
        kind: 'body',
        x: 40,
        y: 448,
        w: 360,
        h: 80,
        text: 'Guided tours at 19.00 and 21.00. The café stays open until close.',
        size: 15,
        align: 'left',
      },
      { kind: 'accent', x: 464, y: 664, w: 96, h: 96, shape: 'circle' },
    ],
  },
  {
    id: 'signal-red',
    name: 'Signal',
    width: 600,
    height: 800,
    background: '#d92323',
    foreground: '#f2efe9',
    accent: '#141414',
    margin: 56,
    spacing: 32,
    columns: 6,
    align: 'left',
    ruleWeight: 4,
    type: { title: 96, subtitle: 32, body: 17, caption: 12 },
    blocks: [
      {
        kind: 'title',
        x: 56,
        y: 56,
        w: 488,
        h: 110,
        text: 'SIGNAL',
        size: 96,
        align: 'left',
      },
      { kind: 'image', x: 56, y: 208, w: 488, h: 320, pattern: 'diagonal' },
      {
        kind: 'body',
        x: 56,
        y: 576,
        w: 400,
        h: 80,
        text: 'A short season of posters about posters. Printed in the gallery, while you watch.',
        size: 17,
        align: 'left',
      },
      {
        kind: 'caption',
        x: 56,
        y: 728,
        w: 488,
        h: 16,
        text: 'PRINT ROOM — LEVEL 2',
        size: 12,
        align: 'left',
      },
    ],
  },
  {
    id: 'quiet-room',
    name: 'The Quiet Room',
    width: 600,
    height: 800,
    background: '#e7e1d5',
    foreground: '#141414',
    accent: '#d92323',
    margin: 64,
    spacing: 24,
    columns: 4,
    align: 'center',
    ruleWeight: 2,
    type: { title: 56, subtitle: 22, body: 16, caption: 11 },
    blocks: [
      {
        kind: 'caption',
        x: 64,
        y: 96,
        w: 472,
        h: 16,
        text: 'READING ROOM',
        size: 11,
        align: 'center',
      },
      {
        kind: 'title',
        x: 64,
        y: 288,
        w: 472,
        h: 140,
        text: 'THE QUIET\nROOM',
        size: 56,
        align: 'center',
      },
      { kind: 'rule', x: 268, y: 464, w: 64, h: 2 },
      {
        kind: 'body',
        x: 144,
        y: 512,
        w: 312,
        h: 72,
        text: 'One table, twelve chairs, and the complete archive of the series so far.',
        size: 16,
        align: 'center',
      },
    ],
  },
  {
    id: 'index',
    name: 'Index 04',
    width: 600,
    height: 800,
    background: '#f2efe9',
    foreground: '#141414',
    accent: '#d92323',
    margin: 48,
    spacing: 16,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 72, subtitle: 26, body: 16, caption: 11 },
    blocks: [
      {
        kind: 'meta',
        x: 48,
        y: 48,
        w: 504,
        h: 16,
        text: 'INDEX — 04',
        size: 11,
        align: 'right',
      },
      {
        kind: 'title',
        x: 48,
        y: 96,
        w: 504,
        h: 170,
        text: 'EVERY\nPOSTER\nSO FAR',
        size: 72,
        align: 'left',
      },
      { kind: 'rule', x: 48, y: 304, w: 504, h: 3 },
      {
        kind: 'body',
        x: 48,
        y: 336,
        w: 504,
        h: 160,
        text: '01 Form & Field\n02 Night Programme\n03 Signal\n04 The Quiet Room',
        size: 16,
        align: 'left',
      },
      { kind: 'accent', x: 48, y: 656, w: 504, h: 24 },
      {
        kind: 'caption',
        x: 48,
        y: 712,
        w: 504,
        h: 16,
        text: 'CATALOGUE AVAILABLE AT THE DESK',
        size: 11,
        align: 'left',
      },
    ],
  },
  {
    id: 'closing-week',
    name: 'Closing Week',
    width: 600,
    height: 800,
    background: '#f2efe9',
    foreground: '#141414',
    accent: '#d92323',
    margin: 48,
    spacing: 24,
    columns: 4,
    align: 'right',
    ruleWeight: 3,
    type: { title: 76, subtitle: 28, body: 16, caption: 11 },
    blocks: [
      { kind: 'accent', x: 48, y: 48, w: 120, h: 120, shape: 'circle' },
      {
        kind: 'caption',
        x: 48,
        y: 208,
        w: 504,
        h: 16,
        text: 'LAST CHANCE',
        size: 11,
        align: 'right',
      },
      {
        kind: 'title',
        x: 48,
        y: 448,
        w: 504,
        h: 180,
        text: 'CLOSING\nWEEK',
        size: 76,
        align: 'right',
      },
      { kind: 'rule', x: 48, y: 656, w: 504, h: 3 },
      {
        kind: 'body',
        x: 240,
        y: 688,
        w: 312,
        h: 56,
        text: 'Everything comes down on Sunday at 18.00 sharp.',
        size: 16,
        align: 'right',
      },
    ],
  },
];

/** The sample set as layout measurements: boxes plus their page. */
export const sampleLayouts = SAMPLE_POSTERS.map((poster) => ({
  id: poster.id,
  name: poster.name,
  page: { width: poster.width, height: poster.height },
  boxes: poster.blocks,
  align: poster.align,
  columns: poster.columns,
}));

export interface SamplePalette {
  name: string;
  background: string;
  foreground: string;
  accent: string;
  palette: string[];
  /** The same colours as RGB, in the token contract's shape. */
  backgroundRgb: RGB;
  inkRgb: RGB;
  accentRgb: RGB;
  paletteRgb: RGB[];
}

/**
 * Colour behaviour across the set, including its inversions. A palette
 * alone would say a red exists; these say it is usually the accent,
 * once the ground, and never the ink on paper.
 */
const SAMPLE_PALETTE_HEX: Omit<
  SamplePalette,
  'backgroundRgb' | 'inkRgb' | 'accentRgb' | 'paletteRgb'
>[] = [
  {
    name: 'Paper / ink / signal',
    background: '#f2efe9',
    foreground: '#141414',
    accent: '#d92323',
    palette: ['#f2efe9', '#141414', '#d92323', '#e7e1d5'],
  },
  {
    name: 'Night inversion',
    background: '#141414',
    foreground: '#f2efe9',
    accent: '#d92323',
    palette: ['#141414', '#f2efe9', '#d92323'],
  },
  {
    name: 'Signal ground',
    background: '#d92323',
    foreground: '#f2efe9',
    accent: '#141414',
    palette: ['#d92323', '#f2efe9', '#141414'],
  },
  {
    name: 'Quiet room',
    background: '#e7e1d5',
    foreground: '#141414',
    accent: '#d92323',
    palette: ['#e7e1d5', '#141414', '#d92323', '#f2efe9'],
  },
];

export const samplePalettes: SamplePalette[] = SAMPLE_PALETTE_HEX.map((entry) => {
  const rgb = (hex: string): RGB => {
    const [r, g, b] = parseHex(hex);
    return { r, g, b };
  };
  return {
    ...entry,
    backgroundRgb: rgb(entry.background),
    inkRgb: rgb(entry.foreground),
    accentRgb: rgb(entry.accent),
    paletteRgb: entry.palette.map(rgb),
  };
});

export const SAMPLE_PALETTES = samplePalettes;

/** Placeholder copy in the voice of the sample set. */
export const sampleContent = {
  headline: 'New work',
  body: 'A short line about the thing itself, set in the system the posters taught us.',
  caption: 'OPEN DAILY 10–18',
  meta: 'No. 01 — SERIES',
};

// ---------------------------------------------------------------------------
// Rasterising a sample, so pixel extraction has something real to chew on
// without shipping image files. Text blocks render as ink bars broken
// into word-like segments (deterministic per string); accent and image
// blocks render as their shapes and patterns. The result is honest
// enough for palette/role/grain extraction, and nobody should frame it.
// ---------------------------------------------------------------------------

function parseHex(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface RenderedSample {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * Render a sample poster to RGBA pixels at the requested size (default
 * 300×400, half scale — plenty for extraction, kind to memory).
 * Accepts a poster object or an index into SAMPLE_POSTERS.
 */
export function renderSamplePixels(
  poster: SamplePoster | number = 0,
  width = 300,
  height = 400,
): RenderedSample {
  const source =
    typeof poster === 'number'
      ? SAMPLE_POSTERS[
          ((poster % SAMPLE_POSTERS.length) + SAMPLE_POSTERS.length) %
            SAMPLE_POSTERS.length
        ]
      : poster;
  const sx = width / source.width;
  const sy = height / source.height;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const background = parseHex(source.background);
  const foreground = parseHex(source.foreground);
  const accent = parseHex(source.accent);

  const set = (x: number, y: number, [r, g, b]: [number, number, number]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  };
  const fillRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    colour: [number, number, number],
  ) => {
    for (let yy = Math.round(y); yy < Math.round(y + h); yy += 1) {
      for (let xx = Math.round(x); xx < Math.round(x + w); xx += 1) set(xx, yy, colour);
    }
  };

  fillRect(0, 0, width, height, background);

  for (const raw of source.blocks) {
    const block = raw as SampleBlock & {
      text?: string;
      size?: number;
      shape?: string;
      pattern?: string;
      align?: string;
    };
    const x = block.x * sx;
    const y = block.y * sy;
    const w = block.w * sx;
    const h = block.h * sy;

    if (block.kind === 'accent') {
      if (block.shape === 'circle') {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const radius = Math.min(w, h) / 2;
        for (let yy = Math.floor(y); yy < y + h; yy += 1) {
          for (let xx = Math.floor(x); xx < x + w; xx += 1) {
            if ((xx - cx) ** 2 + (yy - cy) ** 2 <= radius ** 2) set(xx, yy, accent);
          }
        }
      } else {
        fillRect(x, y, w, h, accent);
      }
    } else if (block.kind === 'image') {
      // Patterned field in ink on a slightly deepened ground.
      const field: [number, number, number] = [
        Math.round(background[0] * 0.88 + foreground[0] * 0.12),
        Math.round(background[1] * 0.88 + foreground[1] * 0.12),
        Math.round(background[2] * 0.88 + foreground[2] * 0.12),
      ];
      fillRect(x, y, w, h, field);
      for (let yy = Math.floor(y); yy < y + h; yy += 1) {
        for (let xx = Math.floor(x); xx < x + w; xx += 1) {
          const on =
            block.pattern === 'dots'
              ? xx % 12 < 4 && yy % 12 < 4
              : block.pattern === 'bars'
                ? xx % 16 < 6
                : (xx + yy) % 18 < 6; // diagonal
          if (on) set(xx, yy, foreground);
        }
      }
    } else if (block.kind === 'rule') {
      fillRect(x, y, w, Math.max(1, h), foreground);
    } else {
      // Text: one ink bar per line, broken into word segments whose
      // lengths come from the actual words. Titles get heavier bars.
      const size = (block.size ?? 16) * sy;
      const lineHeight = Math.max(size * 1.15, 4);
      const barHeight = Math.max(1, size * (block.kind === 'title' ? 0.72 : 0.55));
      const text = block.text ?? block.kind.toUpperCase();
      const advance = size * (block.kind === 'title' ? 0.62 : 0.5);
      let cursorY = y;
      for (const paragraph of text.split('\n')) {
        // Wrap words to the block width, as a renderer would.
        const lines: string[][] = [[]];
        let lineWidth = 0;
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
          const wordWidth = word.length * advance;
          if (lineWidth > 0 && lineWidth + advance + wordWidth > w) {
            lines.push([word]);
            lineWidth = wordWidth;
          } else {
            lines[lines.length - 1].push(word);
            lineWidth += (lineWidth ? advance : 0) + wordWidth;
          }
        }
        for (const line of lines) {
          if (cursorY + barHeight > y + h + lineHeight) break;
          const totalWidth = line.reduce(
            (sum, word) => sum + word.length * advance + advance,
            -advance,
          );
          let cursorX =
            block.align === 'center'
              ? x + Math.max(0, (w - totalWidth) / 2)
              : block.align === 'right'
                ? x + Math.max(0, w - totalWidth)
                : x;
          for (const word of line) {
            // Slight per-word tonal variation keeps the bars from reading
            // as one flat slab to the grain measurement.
            const jitter = (hashSeed(word) % 17) - 8;
            const ink: [number, number, number] = [
              Math.min(255, Math.max(0, foreground[0] + jitter)),
              Math.min(255, Math.max(0, foreground[1] + jitter)),
              Math.min(255, Math.max(0, foreground[2] + jitter)),
            ];
            fillRect(cursorX, cursorY, word.length * advance * 0.92, barHeight, ink);
            cursorX += word.length * advance + advance;
          }
          cursorY += lineHeight;
        }
      }
    }
  }

  return { pixels, width, height };
}
