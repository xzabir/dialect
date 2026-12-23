// Dialect — a compiler for visual identities.
//
// Feed it a set of posters and it extracts the system underneath them:
// palette, spacing unit, type scale, margin ratio, alignment habits.
// That system can then generate new compositions that are structurally
// related to the originals, without copying any single one of them.
//
// Everything here is pure: same posters in, same system out;
// same seed in, same layouts out. No DOM, no dependencies.

export const POSTER_WIDTH = 600;
export const POSTER_HEIGHT = 800;

// ---------------------------------------------------------------------------
// Sample set
//
// Five posters from one (imaginary) exhibition series. They share margins,
// a spacing rhythm and a type scale, but no two use them the same way —
// which is exactly the gap a design system lives in.
// ---------------------------------------------------------------------------

export const SAMPLE_POSTERS = [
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
      { kind: 'meta', x: 48, y: 48, w: 504, h: 16, text: 'EXHIBITION 01 — HALL A', size: 11, align: 'left' },
      { kind: 'rule', x: 48, y: 80, w: 504, h: 3 },
      { kind: 'title', x: 48, y: 112, w: 504, h: 190, text: 'FORM\n& FIELD', size: 84, align: 'left' },
      { kind: 'accent', x: 48, y: 336, w: 96, h: 96 },
      { kind: 'body', x: 48, y: 560, w: 312, h: 96, text: 'Works on paper, steel and projected light. Twelve artists, one room, no plinths.', size: 16, align: 'left' },
      { kind: 'caption', x: 48, y: 720, w: 504, h: 16, text: '04.10 — 18.11 · OPEN DAILY 10–18', size: 11, align: 'left' },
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
      { kind: 'caption', x: 40, y: 40, w: 520, h: 16, text: 'LATE OPENING — FRIDAYS', size: 11, align: 'left' },
      { kind: 'title', x: 40, y: 240, w: 520, h: 150, text: 'NIGHT\nPROGRAMME', size: 64, align: 'left' },
      { kind: 'rule', x: 40, y: 416, w: 160, h: 2 },
      { kind: 'body', x: 40, y: 448, w: 360, h: 80, text: 'Guided tours at 19.00 and 21.00. The café stays open until close.', size: 15, align: 'left' },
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
      { kind: 'title', x: 56, y: 56, w: 488, h: 110, text: 'SIGNAL', size: 96, align: 'left' },
      { kind: 'image', x: 56, y: 208, w: 488, h: 320, pattern: 'diagonal' },
      { kind: 'body', x: 56, y: 576, w: 400, h: 80, text: 'A short season of posters about posters. Printed in the gallery, while you watch.', size: 17, align: 'left' },
      { kind: 'caption', x: 56, y: 728, w: 488, h: 16, text: 'PRINT ROOM — LEVEL 2', size: 12, align: 'left' },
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
      { kind: 'caption', x: 64, y: 96, w: 472, h: 16, text: 'READING ROOM', size: 11, align: 'center' },
      { kind: 'title', x: 64, y: 288, w: 472, h: 140, text: 'THE QUIET\nROOM', size: 56, align: 'center' },
      { kind: 'rule', x: 268, y: 464, w: 64, h: 2 },
      { kind: 'body', x: 144, y: 512, w: 312, h: 72, text: 'One table, twelve chairs, and the complete archive of the series so far.', size: 16, align: 'center' },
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
      { kind: 'meta', x: 48, y: 48, w: 504, h: 16, text: 'INDEX — 04', size: 11, align: 'right' },
      { kind: 'title', x: 48, y: 96, w: 504, h: 170, text: 'EVERY\nPOSTER\nSO FAR', size: 72, align: 'left' },
      { kind: 'rule', x: 48, y: 304, w: 504, h: 3 },
      { kind: 'body', x: 48, y: 336, w: 504, h: 160, text: '01 Form & Field\n02 Night Programme\n03 Signal\n04 The Quiet Room', size: 16, align: 'left' },
      { kind: 'accent', x: 48, y: 656, w: 504, h: 24 },
      { kind: 'caption', x: 48, y: 712, w: 504, h: 16, text: 'CATALOGUE AVAILABLE AT THE DESK', size: 11, align: 'left' },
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
      { kind: 'caption', x: 48, y: 208, w: 504, h: 16, text: 'LAST CHANCE', size: 11, align: 'right' },
      { kind: 'title', x: 48, y: 448, w: 504, h: 180, text: 'CLOSING\nWEEK', size: 76, align: 'right' },
      { kind: 'rule', x: 48, y: 656, w: 504, h: 3 },
      { kind: 'body', x: 240, y: 688, w: 312, h: 56, text: 'Everything comes down on Sunday at 18.00 sharp.', size: 16, align: 'right' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Seeded randomness
// ---------------------------------------------------------------------------

function hashSeed(seed) {
  const text = String(seed ?? 'dialect');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic PRNG (mulberry32). Returns a function yielding [0, 1). */
export function seededRandom(seed) {
  let state = hashSeed(seed) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Small statistics helpers
// ---------------------------------------------------------------------------

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mode(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = values[0];
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

const round = (n, places = 3) => {
  const factor = 10 ** places;
  return Math.round(n * factor) / factor;
};

// ---------------------------------------------------------------------------
// Compilation: posters -> system
// ---------------------------------------------------------------------------

/**
 * Extract a programmable design system from a set of posters.
 *
 * Each poster is expected to carry: background, foreground, accent, margin,
 * spacing, columns, align, ruleWeight and type {title, subtitle, body,
 * caption}. Missing fields fall back to sensible defaults, so partial
 * descriptions still compile.
 */
export function extractSystem(posters = SAMPLE_POSTERS) {
  const source = Array.isArray(posters) && posters.length ? posters : SAMPLE_POSTERS;

  // Palette: every colour in play, weighted by how often it is used.
  // Backgrounds count double — they cover the most area.
  const colourCounts = new Map();
  const pairs = [];
  const pairKeys = new Set();
  for (const poster of source) {
    const background = poster.background ?? '#f2efe9';
    const foreground = poster.foreground ?? '#141414';
    const accent = poster.accent ?? '#d92323';
    colourCounts.set(background, (colourCounts.get(background) ?? 0) + 2);
    colourCounts.set(foreground, (colourCounts.get(foreground) ?? 0) + 1);
    colourCounts.set(accent, (colourCounts.get(accent) ?? 0) + 1);
    const key = `${background}|${foreground}|${accent}`;
    if (!pairKeys.has(key)) {
      pairKeys.add(key);
      pairs.push({ background, foreground, accent });
    }
  }
  const palette = [...colourCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([colour]) => colour);

  // Spacing unit: the largest step every margin and gap is a multiple of.
  const spacingValues = source
    .flatMap((poster) => [poster.margin, poster.spacing])
    .filter((value) => Number.isFinite(value) && value > 0)
    .map(Math.round);
  let spacingUnit = spacingValues.reduce(gcd, 0);
  if (!spacingUnit || spacingUnit < 4) spacingUnit = 8;
  if (spacingUnit > 32) spacingUnit = 32;

  // Margin ratio: margin as a fraction of poster width, so it survives
  // being applied at any size.
  const marginRatio = round(
    median(source.map((poster) => (poster.margin ?? 48) / (poster.width ?? POSTER_WIDTH))),
    4,
  );

  // Type scale: base size plus the ratio each step multiplies by.
  const bodySizes = source.map((poster) => poster.type?.body ?? 16);
  const base = Math.round(median(bodySizes));
  // Measure the ratio role to role (caption -> body -> subtitle -> title)
  // within each poster. Pooling every size in the set would flatten the
  // scale: 15px and 16px body text on different posters is noise, not a step.
  // Title sits two steps above subtitle, hence the square root.
  const ratios = [];
  for (const poster of source) {
    const type = poster.type ?? {};
    if (type.body && type.caption) ratios.push(type.body / type.caption);
    if (type.subtitle && type.body) ratios.push(type.subtitle / type.body);
    if (type.title && type.subtitle) ratios.push(Math.sqrt(type.title / type.subtitle));
  }
  const ratio = round(ratios.length ? median(ratios) : 1.5, 3);
  const sizes = [-1, 0, 1, 2, 3, 4].map((step) => Math.round(base * ratio ** step));

  // Alignment habits: how often the set reaches for each alignment.
  const alignments = source.map((poster) => poster.align ?? 'left');
  const alignmentWeights = { left: 0, center: 0, right: 0 };
  for (const align of alignments) {
    if (align in alignmentWeights) alignmentWeights[align] += 1;
  }
  const totalAlignments = Math.max(1, alignments.length);
  for (const key of Object.keys(alignmentWeights)) {
    alignmentWeights[key] = round(alignmentWeights[key] / totalAlignments, 3);
  }

  // Block rhythm: what kinds of blocks the set tends to be built from.
  const blockKinds = {};
  let blockTotal = 0;
  for (const poster of source) {
    for (const block of poster.blocks ?? []) {
      blockKinds[block.kind] = (blockKinds[block.kind] ?? 0) + 1;
      blockTotal += 1;
    }
  }
  for (const key of Object.keys(blockKinds)) {
    blockKinds[key] = round(blockKinds[key] / Math.max(1, blockTotal), 3);
  }

  return {
    palette,
    pairs,
    spacingUnit,
    marginRatio,
    typeScale: { base, ratio, sizes },
    alignment: { dominant: mode(alignments), weights: alignmentWeights },
    columns: mode(source.map((poster) => poster.columns ?? 4)),
    ruleWeight: Math.round(median(source.map((poster) => poster.ruleWeight ?? 3))),
    blocksPerPoster: round(blockTotal / source.length, 2),
    blockKinds,
    sourceCount: source.length,
  };
}

// ---------------------------------------------------------------------------
// Generation: system + content -> layouts
// ---------------------------------------------------------------------------

function pickWeighted(random, weights) {
  const entries = Object.entries(weights).filter(([, weight]) => weight > 0);
  if (!entries.length) return 'left';
  let roll = random();
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

const pick = (random, list) => list[Math.floor(random() * list.length) % list.length];

/**
 * Generate new poster compositions from a compiled system.
 *
 * Returns layout objects in a 600x800 coordinate space:
 * { background, foreground, accent, margin, titleSize, bodySize, align,
 *   width, height, template, blocks: [{kind, x, y, w, h, text?, size?, ...}] }
 *
 * Block kinds: title, body, caption, meta, rule, accent, image.
 * The same seed always produces the same layouts.
 */
export function generateLayouts(system, options = {}) {
  const {
    seed = 'dialect',
    count = 12,
    headline = 'New work',
    body = 'A short line about the thing itself, set in the system the posters taught us.',
  } = options;

  const sys = system && system.palette ? system : extractSystem();
  const random = seededRandom(seed);
  const width = POSTER_WIDTH;
  const height = POSTER_HEIGHT;
  const unit = sys.spacingUnit || 8;
  const sizes = sys.typeScale?.sizes?.length ? sys.typeScale.sizes : [11, 16, 24, 36, 54, 81];
  const captionSize = sizes[0];
  const bodySize = sys.typeScale?.base || sizes[1];
  // Titles live at the top of the scale, plus the half-step between the
  // two largest sizes for headlines that want presence without shouting.
  const titleSizes = [
    sizes[sizes.length - 3],
    sizes[sizes.length - 2],
    Math.round(Math.sqrt(sizes[sizes.length - 2] * sizes[sizes.length - 1])),
  ];
  const metaText = `No. ${String(1 + Math.floor(random() * 90)).padStart(2, '0')} — SERIES`;

  const layouts = [];

  for (let index = 0; index < count; index += 1) {
    const pair = pick(random, sys.pairs?.length ? sys.pairs : [{ background: sys.palette[0], foreground: sys.palette[1] ?? '#141414', accent: sys.palette[2] ?? '#d92323' }]);
    const align = pickWeighted(random, sys.alignment?.weights ?? { left: 1 });
    // Margin from the extracted ratio, nudged by whole spacing units so
    // compositions vary without leaving the grid.
    const margin = Math.max(
      unit * 3,
      Math.round((sys.marginRatio * width) / unit) * unit + (Math.floor(random() * 3) - 1) * unit,
    );
    const contentWidth = width - margin * 2;
    // Long headlines step down the scale so they still fit their block.
    const headlineLength = String(headline || '').length;
    const titleCap = headlineLength > 28 ? 52 : headlineLength > 18 ? 68 : 92;
    const titleSize = Math.min(pick(random, titleSizes), titleCap);
    const template = Math.floor(random() * 6);
    const rule = sys.ruleWeight || 3;
    const gap = unit * (2 + Math.floor(random() * 3)); // 2–4 units of air
    const title = String(headline || 'Untitled').toUpperCase();
    const blocks = [];
    const add = (block) => blocks.push({ align, ...block });

    // Where a block of a given width sits, given the alignment habit.
    const xFor = (w) => (align === 'center' ? (width - w) / 2 : align === 'right' ? width - margin - w : margin);

    if (template === 0) {
      // Masthead: meta line, rule, big title, body low, accent square.
      add({ kind: 'meta', x: margin, y: margin, w: contentWidth, h: captionSize + 4, text: metaText, size: captionSize });
      add({ kind: 'rule', x: margin, y: margin + unit * 3, w: contentWidth, h: rule });
      add({ kind: 'title', x: margin, y: margin + unit * 5, w: contentWidth, h: titleSize * 2.2, text: title, size: titleSize });
      const accentSize = unit * (4 + Math.floor(random() * 4));
      add({ kind: 'accent', x: xFor(accentSize), y: height * 0.52, w: accentSize, h: accentSize, shape: random() < 0.3 ? 'circle' : 'rect' });
      add({ kind: 'body', x: xFor(contentWidth * 0.62), y: height - margin - bodySize * 5, w: contentWidth * 0.62, h: bodySize * 4, text: body, size: bodySize });
    } else if (template === 1) {
      // Image field: title over a patterned block, caption underneath.
      add({ kind: 'title', x: margin, y: margin, w: contentWidth, h: titleSize * 2.2, text: title, size: titleSize });
      const imageY = margin + titleSize * 2.2 + gap;
      add({ kind: 'image', x: margin, y: imageY, w: contentWidth, h: height * 0.34, pattern: pick(random, ['diagonal', 'dots', 'bars']) });
      add({ kind: 'body', x: xFor(contentWidth * 0.7), y: imageY + height * 0.34 + gap, w: contentWidth * 0.7, h: bodySize * 4, text: body, size: bodySize });
      add({ kind: 'caption', x: margin, y: height - margin - captionSize, w: contentWidth, h: captionSize + 4, text: metaText, size: captionSize });
    } else if (template === 2) {
      // Accent panel: a colour field carries the lower half.
      const panelY = height * (0.52 + random() * 0.14);
      add({ kind: 'caption', x: margin, y: margin, w: contentWidth, h: captionSize + 4, text: metaText, size: captionSize });
      add({ kind: 'title', x: margin, y: margin + gap, w: contentWidth, h: titleSize * 2.2, text: title, size: titleSize });
      add({ kind: 'accent', x: 0, y: panelY, w: width, h: height - panelY });
      add({ kind: 'body', x: xFor(contentWidth * 0.66), y: panelY + gap, w: contentWidth * 0.66, h: bodySize * 5, text: body, size: bodySize, onAccent: true });
      add({ kind: 'caption', x: margin, y: height - margin - captionSize, w: contentWidth, h: captionSize + 4, text: 'OPEN DAILY 10–18', size: captionSize, onAccent: true });
    } else if (template === 3) {
      // Index: numbered lines under a rule, title anchored low.
      add({ kind: 'meta', x: margin, y: margin, w: contentWidth, h: captionSize + 4, text: metaText, size: captionSize });
      add({ kind: 'rule', x: margin, y: margin + unit * 3, w: contentWidth, h: rule });
      const lines = String(body || '')
        .split(/[.!?]\s+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 4);
      const list = (lines.length ? lines : [String(body)]).map((line, i) => `${String(i + 1).padStart(2, '0')}  ${line}`).join('\n');
      add({ kind: 'body', x: margin, y: margin + unit * 5, w: contentWidth, h: bodySize * 7, text: list, size: bodySize });
      add({ kind: 'accent', x: xFor(unit * 6), y: height * 0.56, w: unit * 6, h: unit, shape: 'rect' });
      add({ kind: 'title', x: margin, y: height - margin - titleSize * 2.1, w: contentWidth, h: titleSize * 2.1, text: title, size: titleSize });
    } else if (template === 4) {
      // Quiet centre: everything gathers in the middle of the page.
      const centreAlign = 'center';
      blocks.push({ kind: 'caption', x: margin, y: height * 0.18, w: contentWidth, h: captionSize + 4, text: metaText, size: captionSize, align: centreAlign });
      blocks.push({ kind: 'title', x: margin, y: height * 0.34, w: contentWidth, h: titleSize * 2.2, text: title, size: titleSize, align: centreAlign });
      blocks.push({ kind: 'rule', x: (width - unit * 6) / 2, y: height * 0.34 + titleSize * 2.2 + gap, w: unit * 6, h: rule, align: centreAlign });
      blocks.push({ kind: 'body', x: (width - contentWidth * 0.6) / 2, y: height * 0.34 + titleSize * 2.2 + gap * 2, w: contentWidth * 0.6, h: bodySize * 4, text: body, size: bodySize, align: centreAlign });
    } else {
      // Split column: narrow text column against a tall image field.
      const columnWidth = contentWidth * 0.52;
      const imageWidth = contentWidth - columnWidth - gap;
      const imageX = align === 'right' ? margin : margin + columnWidth + gap;
      const textX = align === 'right' ? width - margin - columnWidth : margin;
      add({ kind: 'image', x: imageX, y: margin, w: imageWidth, h: height - margin * 2, pattern: pick(random, ['diagonal', 'dots', 'bars']) });
      add({ kind: 'caption', x: textX, y: margin, w: columnWidth, h: captionSize + 4, text: metaText, size: captionSize });
      add({ kind: 'title', x: textX, y: margin + gap, w: columnWidth, h: titleSize * 3.2, text: title, size: Math.round(titleSize * 0.78) });
      add({ kind: 'rule', x: textX, y: height * 0.62, w: unit * 5, h: rule });
      add({ kind: 'body', x: textX, y: height * 0.62 + gap, w: columnWidth, h: bodySize * 6, text: body, size: bodySize });
    }

    layouts.push({
      background: pair.background,
      foreground: pair.foreground,
      accent: pair.accent,
      margin,
      titleSize,
      bodySize,
      align: template === 4 ? 'center' : align,
      width,
      height,
      template,
      seed: `${seed}:${index}`,
      blocks: blocks.map((block) => ({
        ...block,
        x: Math.round(block.x),
        y: Math.round(block.y),
        w: Math.round(block.w),
        h: Math.round(block.h),
      })),
    });
  }

  return layouts;
}
