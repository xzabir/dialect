// Generation: tokens + content -> compositions.
//
// Constraint-based, not template-stamping. Each composition is assembled
// block by block on the extracted grid: a block declares the column spans
// it may occupy and the vertical zone it prefers, candidate placements
// are drawn from the seeded rng, and a candidate is accepted only if it
// sits inside the margins, snaps to column edges, and clears every block
// already placed (text blocks clear each other by at least one spacing
// unit). Optional blocks that cannot be placed are dropped rather than
// overlapped; required blocks shrink down the type scale until they fit.
//
// The same tokens, content, and seed always produce the same
// compositions, element for element. Composition i is forked from
// `seed:i`, so asking for more compositions never reshuffles the first
// ones — count is a prefix, not a new roll.

import type { Composition, DesignTokens, RGB } from './types';
import { createRng, hashSeed, type Rng, type Seed } from './rng';

export const POSTER_WIDTH = 600;
export const POSTER_HEIGHT = 800;

export interface CompositionContent {
  headline?: string;
  body?: string;
  caption?: string;
  meta?: string;
}

export interface GenerateOptions {
  seed?: Seed;
  count?: number;
  width?: number;
  height?: number;
}

type Align = 'left' | 'center' | 'right';

/** A normalised view of the tokens, tolerant of partial/hand-edited sets. */
interface System {
  pairs: ColourPair[];
  spacingUnit: number;
  marginRatio: number;
  typeSizes: number[];
  baseSize: number;
  alignmentWeights: Partial<Record<Align, number>>;
  columns: number;
  gutter: number;
  ruleWeight: number;
  blockKinds: Record<string, number>;
  grain: number;
}

type ColourLike = string | RGB | { r: number; g: number; b: number };

function toRgb(colour: ColourLike | undefined, fallback: RGB): RGB {
  if (!colour) return fallback;
  if (typeof colour === 'object') {
    return { r: Math.round(colour.r), g: Math.round(colour.g), b: Math.round(colour.b) };
  }
  const value = colour.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const n = parseInt(full, 16);
  return Number.isFinite(n)
    ? { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
    : fallback;
}

const toHex = ({ r, g, b }: RGB): string =>
  `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

interface ColourPair {
  background: RGB;
  foreground: RGB;
  accent: RGB;
}

/** Tokens as generation reads them: the contract, plus measured detail. */
interface RawTokens {
  palette?: ColourLike[];
  background?: ColourLike;
  ink?: ColourLike;
  foreground?: ColourLike;
  accent?: ColourLike;
  pairs?: {
    background?: ColourLike;
    foreground?: ColourLike;
    ink?: ColourLike;
    accent?: ColourLike;
  }[];
  spacingUnit?: number;
  typeScale?: number[] | { base?: number; ratio?: number; sizes?: number[] };
  typeScaleDetail?: { base?: number; ratio?: number; sizes?: number[] };
  alignment?: string | { weights?: Partial<Record<Align, number>> };
  alignmentWeights?: Partial<Record<Align, number>>;
  marginRatio?: number;
  gridColumns?: number;
  columns?: number;
  gutter?: number;
  columnGutter?: number;
  ruleWeight?: number;
  blockKinds?: Record<string, number>;
  texture?: number | { grain?: number };
  grain?: number;
}

function normalise(
  tokens: DesignTokens | Partial<DesignTokens> | null | undefined,
): System {
  const t = (tokens ?? {}) as RawTokens;
  const palette: ColourLike[] =
    Array.isArray(t.palette) && t.palette.length
      ? t.palette
      : ['#f2efe9', '#141414', '#d92323'];
  const background = toRgb(t.background ?? palette[0], { r: 242, g: 239, b: 233 });
  const foreground = toRgb(t.ink ?? t.foreground ?? palette[1], { r: 20, g: 20, b: 20 });
  const accent = toRgb(t.accent ?? palette[2], foreground);
  const pairs: ColourPair[] =
    Array.isArray(t.pairs) && t.pairs.length
      ? t.pairs.map((p) => ({
          background: toRgb(p.background, background),
          foreground: toRgb(p.foreground ?? p.ink, foreground),
          accent: toRgb(p.accent, accent),
        }))
      : [{ background, foreground, accent }];
  const spacingUnit = Math.max(2, Math.round(t.spacingUnit || 8));
  const rawSizes: number[] = Array.isArray(t.typeScale)
    ? t.typeScale
    : Array.isArray(t.typeScale?.sizes)
      ? t.typeScale.sizes
      : [11, 16, 24, 36, 54, 81];
  const sizes = [...rawSizes].filter((n) => n > 0).sort((a, b) => a - b);
  const alignmentWeights: Partial<Record<Align, number>> =
    t.alignmentWeights ??
    (typeof t.alignment === 'object' && t.alignment?.weights
      ? t.alignment.weights
      : t.alignment === 'center'
        ? { center: 1 }
        : t.alignment === 'mixed'
          ? { left: 0.6, center: 0.25, right: 0.15 }
          : { left: 1 });
  return {
    pairs,
    spacingUnit,
    marginRatio: Math.min(0.25, Math.max(0.02, t.marginRatio ?? 0.08)),
    typeSizes: sizes.length ? sizes : [11, 16, 24, 36, 54, 81],
    baseSize:
      t.typeScaleDetail?.base ||
      (Array.isArray(t.typeScale) ? undefined : t.typeScale?.base) ||
      sizes[Math.min(1, sizes.length - 1)] ||
      16,
    alignmentWeights,
    columns: Math.min(12, Math.max(2, Math.round(t.gridColumns || t.columns || 6))),
    gutter: Math.max(
      spacingUnit,
      Math.round(t.gutter ?? t.columnGutter ?? spacingUnit * 2),
    ),
    ruleWeight: Math.max(1, Math.round(t.ruleWeight || 3)),
    blockKinds: t.blockKinds ?? {},
    grain: typeof t.texture === 'number' ? t.texture : (t.texture?.grain ?? t.grain ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Text measurement, roughly but honestly: average glyph advance as a
// fraction of size, wider for display caps than for body text.
// ---------------------------------------------------------------------------

function textHeight(text: string, size: number, width: number, kind: string): number {
  const advance = kind === 'title' ? 0.6 : 0.5;
  const lineHeight = kind === 'title' ? 1.02 : 1.4;
  const charsPerLine = Math.max(4, Math.floor(width / (size * advance)));
  let lines = 0;
  for (const paragraph of String(text).split('\n')) {
    // Greedy word wrap, so a long word costs a line of its own.
    let lineLength = 0;
    lines += 1;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (lineLength > 0 && lineLength + 1 + word.length > charsPerLine) {
        lines += 1;
        lineLength = word.length;
      } else {
        lineLength += (lineLength ? 1 : 0) + word.length;
      }
    }
  }
  return Math.ceil(lines * size * lineHeight);
}

// ---------------------------------------------------------------------------
// The placement solver
// ---------------------------------------------------------------------------

interface Placed {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  size?: number;
  shape?: string;
  pattern?: string;
  align?: Align;
}

const overlaps = (a: Placed, b: Placed, clearance: number): boolean =>
  a.x - clearance < b.x + b.w &&
  a.x + a.w + clearance > b.x &&
  a.y - clearance < b.y + b.h &&
  a.y + a.h + clearance > b.y;

interface Grid {
  margin: number;
  contentWidth: number;
  columnWidth: number;
  columns: number;
  gutter: number;
  unit: number;
  width: number;
  height: number;
}

/** x/w for a block spanning `span` columns starting at column `start`. */
function columnBox(grid: Grid, start: number, span: number): { x: number; w: number } {
  const x = grid.margin + start * (grid.columnWidth + grid.gutter);
  const w = span * grid.columnWidth + (span - 1) * grid.gutter;
  return { x: Math.round(x), w: Math.round(w) };
}

const snap = (value: number, unit: number) => Math.round(value / unit) * unit;

interface BlockRequest {
  kind: string;
  /** Column spans this block may occupy, most preferred first. */
  spans: number[];
  height: number;
  /** Vertical zone as fractions of page height: [earliest, latest] top. */
  zone: [number, number];
  align: Align;
  required: boolean;
  text?: string;
  size?: number;
  shape?: string;
  pattern?: string;
  /** Anchor to the flow cursor instead of searching the whole zone. */
  after?: boolean;
}

/**
 * Place one block. Candidates are enumerated on the grid (every legal
 * column start for each span, y snapped to the spacing unit across the
 * zone), shuffled by the seeded rng with a bias toward the alignment
 * habit and the zone's preferred end, then tested against the blocks
 * already placed. First candidate that clears wins; none clearing means
 * the block is dropped (optional) or reported unplaced (required).
 */
function place(
  rng: Rng,
  grid: Grid,
  placed: Placed[],
  request: BlockRequest,
  flowY: number,
): Placed | null {
  const clearance = grid.unit;
  const zoneTop = request.after
    ? flowY
    : Math.max(grid.margin, snap(request.zone[0] * grid.height, grid.unit));
  const zoneBottom = Math.min(
    grid.height - grid.margin - request.height,
    snap(request.zone[1] * grid.height, grid.unit),
  );
  if (zoneBottom < zoneTop) return null;

  const candidates: { x: number; y: number; w: number; score: number }[] = [];
  for (const span of request.spans) {
    if (span > grid.columns) continue;
    for (let start = 0; start + span <= grid.columns; start += 1) {
      const { x, w } = columnBox(grid, start, span);
      // Alignment habit as a soft constraint: candidates that hug the
      // habitual edge score better, but the rng can still overrule.
      const alignScore =
        request.align === 'left'
          ? start
          : request.align === 'right'
            ? grid.columns - (start + span)
            : Math.abs(start + span / 2 - grid.columns / 2);
      const steps = Math.max(1, Math.floor((zoneBottom - zoneTop) / grid.unit));
      // Sample y positions rather than enumerating every unit: enough
      // variety to feel composed, few enough to stay fast.
      const ySamples = new Set<number>([zoneTop, zoneBottom]);
      for (let i = 0; i < 10; i += 1) {
        ySamples.add(zoneTop + Math.floor(rng.next() * (steps + 1)) * grid.unit);
      }
      for (const y of ySamples) {
        candidates.push({
          x,
          y,
          w,
          // Lower is better; the rng jitter is what makes cousins differ.
          score: alignScore * 2 + ((y - zoneTop) / grid.height) * 3 + rng.next() * 4,
        });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);

  for (const candidate of candidates) {
    const block: Placed = {
      kind: request.kind,
      x: candidate.x,
      y: candidate.y,
      w: candidate.w,
      h: request.height,
      ...(request.text !== undefined ? { text: request.text } : {}),
      ...(request.size !== undefined ? { size: request.size } : {}),
      ...(request.shape ? { shape: request.shape } : {}),
      ...(request.pattern ? { pattern: request.pattern } : {}),
      align: request.align,
    } as Placed;
    if (block.y + block.h > grid.height - grid.margin + grid.unit) continue;
    if (placed.some((other) => overlaps(block, other, clearance))) continue;
    placed.push(block);
    return block;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Composition assembly
// ---------------------------------------------------------------------------

function composeOne(
  system: System,
  content: Required<CompositionContent>,
  seed: Seed,
  index: number,
  width: number,
  height: number,
): Composition {
  const rng = createRng(`${String(seed)}:${index}`);
  const unit = system.spacingUnit;
  const pair = rng.pick(system.pairs);
  const align = rng.weighted<Align>(system.alignmentWeights, 'left');

  // Margin from the extracted ratio, nudged by whole spacing units so
  // compositions vary without leaving the grid.
  const margin = Math.max(
    unit * 3,
    snap(system.marginRatio * width, unit) + rng.int(-1, 1) * unit,
  );
  const contentWidth = width - margin * 2;
  const columns = system.columns;
  const gutter = Math.min(system.gutter, Math.floor(contentWidth / columns / 2));
  const grid: Grid = {
    margin,
    contentWidth,
    columnWidth: (contentWidth - gutter * (columns - 1)) / columns,
    columns,
    gutter,
    unit,
    width,
    height,
  };

  const sizes = system.typeSizes;
  const captionSize = sizes[0];
  const bodySize = system.baseSize;
  // Titles live at the top of the scale; long headlines step down so
  // they fit their measure instead of overflowing it.
  const titleCandidates = [
    sizes[sizes.length - 1],
    sizes[sizes.length - 2] ?? sizes[sizes.length - 1],
    Math.round(Math.sqrt((sizes[sizes.length - 2] ?? 54) * sizes[sizes.length - 1])),
  ].filter((s) => s >= bodySize * 1.8);
  let titleSize = rng.pick(
    titleCandidates.length ? titleCandidates : [sizes[sizes.length - 1]],
  );
  const headline = content.headline.toUpperCase();
  const titleSpan = rng.pick([
    columns,
    columns,
    Math.max(2, columns - 1),
    Math.max(2, Math.ceil(columns * 0.75)),
  ]);
  const titleWidth = columnBox(grid, 0, titleSpan).w;
  while (
    titleSize > bodySize * 1.6 &&
    textHeight(headline, titleSize, titleWidth, 'title') > height * 0.42
  ) {
    titleSize = Math.round(titleSize * 0.88);
  }
  const titleHeight = snap(textHeight(headline, titleSize, titleWidth, 'title'), unit);

  const bodySpan = rng.pick([
    Math.max(2, Math.ceil(columns * 0.5)),
    Math.max(2, Math.ceil(columns * 0.62)),
    Math.max(2, Math.ceil(columns * 0.75)),
    columns,
  ]);
  const bodyWidth = columnBox(grid, 0, bodySpan).w;
  const bodyHeight = snap(textHeight(content.body, bodySize, bodyWidth, 'body'), unit);

  // Structural archetype: where the mass collects. The tokens bias the
  // choice (a corpus heavy on image blocks gets image fields more often)
  // but every archetype stays reachable.
  const kindWeight = (kind: string, fallback: number) =>
    system.blockKinds[kind] !== undefined ? 0.25 + system.blockKinds[kind] * 4 : fallback;
  type Archetype = 'masthead' | 'image' | 'quiet' | 'index' | 'split' | 'foot';
  const archetype = rng.weighted<Archetype>(
    {
      masthead: 1,
      image: kindWeight('image', 0.7),
      quiet: align === 'center' ? 1.4 : 0.55,
      index: 0.7,
      split: columns >= 4 ? 0.8 : 0.2,
      foot: 0.7,
    },
    'masthead',
  );

  const placed: Placed[] = [];
  const gap = unit * rng.int(2, 4);
  const metaText = content.meta;
  const captionHeight = snap(captionSize * 1.4, unit);

  const meta: BlockRequest = {
    kind: 'meta',
    spans: [columns],
    height: captionHeight,
    zone: [0, 0.12],
    align,
    required: false,
    text: metaText,
    size: captionSize,
  };
  const caption: BlockRequest = {
    kind: 'caption',
    spans: [columns, Math.max(2, columns - 1)],
    height: captionHeight,
    zone: [0.86, 1],
    align,
    required: false,
    text: content.caption,
    size: captionSize,
  };
  const rule: BlockRequest = {
    kind: 'rule',
    spans: [columns, Math.max(1, Math.ceil(columns / 3))],
    height: system.ruleWeight,
    zone: [0.08, 0.9],
    align,
    required: false,
  };
  const title = (zone: [number, number]): BlockRequest => ({
    kind: 'title',
    spans: [titleSpan, columns],
    height: titleHeight,
    zone,
    align,
    required: true,
    text: headline,
    size: titleSize,
  });
  const body = (zone: [number, number]): BlockRequest => ({
    kind: 'body',
    spans: [bodySpan, Math.max(2, columns - 1), columns],
    height: bodyHeight,
    zone,
    align,
    required: true,
    text: content.body,
    size: bodySize,
  });
  const accentBlock = (zone: [number, number]): BlockRequest => {
    const span = rng.pick([1, 2, 2, Math.max(1, Math.ceil(columns / 3))]);
    const square = rng.chance(0.7);
    return {
      kind: 'accent',
      spans: [span],
      height: square ? snap(columnBox(grid, 0, span).w, unit) : unit * rng.int(1, 3),
      zone,
      align,
      required: false,
      shape: rng.chance(0.3) ? 'circle' : 'rect',
    };
  };
  const imageBlock = (zone: [number, number], span: number, h: number): BlockRequest => ({
    kind: 'image',
    spans: [span],
    height: snap(h, unit),
    zone,
    align,
    required: false,
    pattern: rng.pick(['diagonal', 'dots', 'bars']),
  });

  // Each archetype is an ordering of requests with zones; the solver
  // does the rest. Required blocks (title, body) go first within their
  // zone claims so decoration never crowds out the words.
  let requests: BlockRequest[] = [];
  if (archetype === 'masthead') {
    requests = [
      title([0.06, 0.2]),
      body([0.68, 0.92]),
      meta,
      { ...rule, zone: [0.04, 0.16] },
      accentBlock([0.42, 0.68]),
      caption,
    ];
  } else if (archetype === 'image') {
    requests = [
      title([0.04, 0.16]),
      imageBlock([0.3, 0.52], columns, height * rng.range(0.26, 0.38)),
      body([0.72, 0.92]),
      caption,
      accentBlock([0.6, 0.8]),
    ];
  } else if (archetype === 'quiet') {
    const centred = { align: 'center' as Align };
    requests = [
      { ...title([0.3, 0.44]), ...centred },
      { ...body([0.58, 0.78]), ...centred },
      { ...meta, ...centred, zone: [0.14, 0.24] },
      {
        ...rule,
        ...centred,
        spans: [Math.max(1, Math.ceil(columns / 4))],
        zone: [0.5, 0.62],
      },
    ];
  } else if (archetype === 'index') {
    const lines = content.body
      .split(/(?<=[.!?])\s+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 4);
    const list = (lines.length ? lines : [content.body])
      .map((line, i) => `${String(i + 1).padStart(2, '0')}  ${line}`)
      .join('\n');
    requests = [
      {
        ...body([0.16, 0.3]),
        text: list,
        height: snap(textHeight(list, bodySize, bodyWidth, 'body'), unit),
      },
      title([0.66, 0.86]),
      meta,
      { ...rule, zone: [0.08, 0.18] },
      accentBlock([0.48, 0.66]),
    ];
  } else if (archetype === 'split') {
    const imageSpan = Math.max(2, Math.floor(columns / 2));
    requests = [
      imageBlock([0.04, 0.1], imageSpan, height - margin * 2 - unit * 4),
      title([0.14, 0.3]),
      body([0.62, 0.86]),
      meta,
      { ...rule, spans: [Math.max(1, Math.ceil(columns / 4))], zone: [0.52, 0.64] },
    ];
  } else {
    // foot: the title anchors the baseline, air above it.
    requests = [
      title([0.62, 0.8]),
      body([0.84, 0.96]),
      accentBlock([0.06, 0.3]),
      meta,
      { ...rule, zone: [0.56, 0.68] },
    ];
  }

  // Words before decoration: required blocks claim their zones first,
  // so an accent square can never crowd out the headline. The sort is
  // stable, so archetype ordering survives within each class.
  const ordered = [...requests].sort((a, b) => Number(b.required) - Number(a.required));
  let flowY = margin;
  for (const request of ordered) {
    const block = place(rng, grid, placed, request, flowY);
    if (block) {
      flowY = Math.max(flowY, block.y + block.h + gap);
    } else if (request.required) {
      // Shrink down the scale and search the whole page before giving
      // up: a composition without its headline is not a composition.
      let rescued: Placed | null = null;
      for (const scale of [0.85, 0.7, 0.55, 0.4]) {
        rescued = place(
          rng,
          grid,
          placed,
          {
            ...request,
            spans: [columns],
            height: Math.max(unit * 2, Math.floor(request.height * scale)),
            size: request.size
              ? Math.max(captionSize, Math.round(request.size * scale))
              : request.size,
            zone: [0, 1],
          },
          margin,
        );
        if (rescued) break;
      }
      if (!rescued) {
        // Evict decoration and try once more at full size.
        for (let i = placed.length - 1; i >= 0; i -= 1) {
          if (!['title', 'body'].includes(placed[i].kind)) placed.splice(i, 1);
        }
        place(rng, grid, placed, { ...request, spans: [columns], zone: [0, 1] }, margin);
      }
    }
  }

  // Reading order, top to bottom, so renderers and diffs stay sane.
  placed.sort((a, b) => a.y - b.y || a.x - b.x);

  // Map internal block kinds onto the contract's four element kinds:
  // meta/caption are small body voices, an accent field is an image
  // field. The richer block list rides along as `blocks` for renderers
  // that want the distinction.
  const elementKind = (kind: string): string =>
    kind === 'title'
      ? 'headline'
      : kind === 'rule'
        ? 'rule'
        : kind === 'image' || kind === 'accent'
          ? 'image'
          : 'body';
  const elements = placed.map((block) => ({
    kind: elementKind(block.kind),
    x: block.x,
    y: block.y,
    w: block.w,
    h: block.h,
    ...(block.text !== undefined ? { text: block.text } : {}),
    color:
      block.kind === 'accent'
        ? pair.accent
        : block.kind === 'image'
          ? pair.foreground
          : pair.foreground,
    ...(block.size !== undefined ? { fontSize: block.size } : {}),
    align: block.align ?? align,
  }));

  const composition = {
    // The contract shape (see ./types).
    seed: hashSeed(`${String(seed)}:${index}`),
    width,
    height,
    background: pair.background,
    elements,
    // Detail beyond the contract slots.
    id: `${String(seed)}:${index}`,
    seedLabel: `${String(seed)}:${index}`,
    foreground: pair.foreground,
    ink: pair.foreground,
    accent: pair.accent,
    backgroundHex: toHex(pair.background),
    foregroundHex: toHex(pair.foreground),
    accentHex: toHex(pair.accent),
    margin,
    align: archetype === 'quiet' ? 'center' : align,
    template: archetype,
    archetype,
    columns,
    gutter,
    spacingUnit: unit,
    titleSize,
    bodySize,
    grain: system.grain,
    texture: system.grain,
    blocks: placed,
  };
  return composition as unknown as Composition;
}

/**
 * Generate `count` compositions from tokens and content.
 *
 * Deterministic per seed: the same tokens, content, and seed replay the
 * same compositions, and the first n compositions do not change when a
 * larger count is requested. Every block is grid-aligned, inside the
 * margins, and clear of every other block.
 */
export function generateCompositions(
  tokens: DesignTokens | Partial<DesignTokens>,
  content: CompositionContent | string = {},
  seed: Seed | GenerateOptions = 'dialect',
  count = 12,
): Composition[] {
  const options: GenerateOptions = typeof seed === 'object' ? seed : { seed, count };
  const finalSeed = options.seed ?? 'dialect';
  const finalCount = Math.max(0, Math.floor(options.count ?? count ?? 12));
  const width = options.width ?? POSTER_WIDTH;
  const height = options.height ?? POSTER_HEIGHT;
  const system = normalise(tokens);
  const resolved: Required<CompositionContent> =
    typeof content === 'string'
      ? {
          headline: content || 'New work',
          body: 'A short line about the thing itself, set in the system the posters taught us.',
          caption: 'OPEN DAILY 10–18',
          meta: 'No. 01 — SERIES',
        }
      : {
          headline: content.headline || 'New work',
          body:
            content.body ||
            'A short line about the thing itself, set in the system the posters taught us.',
          caption: content.caption || 'OPEN DAILY 10–18',
          meta: content.meta || 'No. 01 — SERIES',
        };

  return Array.from({ length: finalCount }, (_, index) =>
    composeOne(system, resolved, finalSeed, index, width, height),
  );
}
