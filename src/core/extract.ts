// Extraction: measurements in, tokens out.
//
// Two doors into the same token shape. Pixels tell us about colour
// behaviour and surface (palette, roles, grain); boxes tell us about
// structure (spacing rhythm, type ratios, alignment habit, margins,
// columns). Neither door invents what it cannot see: pixel extraction
// leaves type at a neutral scale, layout extraction leaves colour alone,
// and mergeTokens() is how the two halves become one system.
//
// Everything is pure and deterministic. Same input, same tokens.

import type { DesignTokens, RGB } from './types';

// ---------------------------------------------------------------------------
// Small statistics helpers
// ---------------------------------------------------------------------------

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, places = 3) => {
  const factor = 10 ** places;
  return Math.round(n * factor) / factor;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mode<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const toHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b].map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('')}`;

/** Relative luminance (sRGB), 0..1. */
function luminance({ r, g, b }: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two colours, 1..21. */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** HSV saturation, 0..1. Greys sit at 0, signal red near 1. */
function saturation({ r, g, b }: Rgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

/** Perceptually-weighted RGB distance (redmean approximation). */
function colourDistance(a: Rgb, b: Rgb): number {
  const meanR = (a.r + b.r) / 2;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(
    (2 + meanR / 256) * dr * dr + 4 * dg * dg + (2 + (255 - meanR) / 256) * db * db,
  );
}

// ---------------------------------------------------------------------------
// Median-cut quantisation
//
// Repeatedly split the colour box with the widest channel range (weighted
// by population, so a huge near-flat ground does not hog every split) at
// its population median along that channel. Each surviving box contributes
// its weighted average colour and its share of the image.
// ---------------------------------------------------------------------------

interface ColourBox {
  pixels: Rgb[];
}

function channelRange(pixels: Rgb[]): { channel: 'r' | 'g' | 'b'; span: number } {
  let best: { channel: 'r' | 'g' | 'b'; span: number } = { channel: 'r', span: -1 };
  for (const channel of ['r', 'g', 'b'] as const) {
    let lo = 255;
    let hi = 0;
    for (const p of pixels) {
      if (p[channel] < lo) lo = p[channel];
      if (p[channel] > hi) hi = p[channel];
    }
    if (hi - lo > best.span) best = { channel, span: hi - lo };
  }
  return best;
}

function medianCut(pixels: Rgb[], targetBoxes: number): { colour: Rgb; share: number }[] {
  if (!pixels.length) return [];
  const boxes: ColourBox[] = [{ pixels }];
  while (boxes.length < targetBoxes) {
    // Split the box whose colour spread matters most: span scaled by the
    // square root of its population, so small-but-vivid accents (a red
    // rule on a paper ground) still earn a box of their own.
    let splitIndex = -1;
    let splitScore = 0;
    let splitChannel: 'r' | 'g' | 'b' = 'r';
    boxes.forEach((box, index) => {
      if (box.pixels.length < 2) return;
      const { channel, span } = channelRange(box.pixels);
      const score = span * Math.sqrt(box.pixels.length);
      if (span > 8 && score > splitScore) {
        splitScore = score;
        splitIndex = index;
        splitChannel = channel;
      }
    });
    if (splitIndex < 0) break;
    const [box] = boxes.splice(splitIndex, 1);
    // Split at the midpoint of the channel range, not the population
    // median. On a poster that is 90% paper, a population-median split
    // keeps halving the paper and averages the red rule into the ink;
    // a range split separates colours that are actually far apart and
    // leaves each cluster's share honest.
    let lo = 255;
    let hi = 0;
    for (const px of box.pixels) {
      if (px[splitChannel] < lo) lo = px[splitChannel];
      if (px[splitChannel] > hi) hi = px[splitChannel];
    }
    const threshold = (lo + hi) / 2;
    const below = box.pixels.filter((px) => px[splitChannel] <= threshold);
    const above = box.pixels.filter((px) => px[splitChannel] > threshold);
    if (!below.length || !above.length) {
      const sorted = [...box.pixels].sort((a, b) => a[splitChannel] - b[splitChannel]);
      const mid = Math.floor(sorted.length / 2);
      boxes.push({ pixels: sorted.slice(0, mid) }, { pixels: sorted.slice(mid) });
    } else {
      boxes.push({ pixels: below }, { pixels: above });
    }
  }

  const total = pixels.length;
  const clusters = boxes
    .filter((box) => box.pixels.length)
    .map((box) => {
      const sum = box.pixels.reduce(
        (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
        { r: 0, g: 0, b: 0 },
      );
      const n = box.pixels.length;
      return {
        colour: { r: sum.r / n, g: sum.g / n, b: sum.b / n },
        share: n / total,
      };
    })
    .sort((a, b) => b.share - a.share);

  // Median-cut happily returns three near-identical paper whites. Fold
  // clusters that a reader would call the same colour into one entry,
  // keeping the combined share.
  const merged: { colour: Rgb; share: number }[] = [];
  for (const cluster of clusters) {
    const twin = merged.find((m) => colourDistance(m.colour, cluster.colour) < 28);
    if (twin) {
      const share = twin.share + cluster.share;
      twin.colour = {
        r: (twin.colour.r * twin.share + cluster.colour.r * cluster.share) / share,
        g: (twin.colour.g * twin.share + cluster.colour.g * cluster.share) / share,
        b: (twin.colour.b * twin.share + cluster.colour.b * cluster.share) / share,
      };
      twin.share = share;
    } else {
      merged.push({ colour: { ...cluster.colour }, share: cluster.share });
    }
  }
  return merged.sort((a, b) => b.share - a.share);
}

// ---------------------------------------------------------------------------
// Pixel extraction
// ---------------------------------------------------------------------------

export interface PixelExtractionOptions {
  /** Palette entries to aim for before near-duplicates fold. Default 8. */
  paletteSize?: number;
}

const NEUTRAL_TYPE = { base: 16, ratio: 1.5, sizes: [11, 16, 24, 36, 54, 81] };
const rgbOf = (c: Rgb): RGB => ({
  r: Math.round(c.r),
  g: Math.round(c.g),
  b: Math.round(c.b),
});

/**
 * Extract tokens from raw pixels: palette by median-cut, colour roles
 * (background / ink / accent), and surface texture from grain.
 *
 * `pixels` is RGBA (ImageData order) or RGB; the stride is inferred from
 * the buffer length. Fully transparent pixels are ignored. Large images
 * are stride-sampled to ~24k points — plenty for a palette, and the
 * sampling is a fixed stride, so results stay deterministic.
 */
export function extractTokensFromPixels(
  pixels: Uint8ClampedArray | Uint8Array | readonly number[],
  width: number,
  height: number,
  options: PixelExtractionOptions = {},
): DesignTokens {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const count = w * h;
  const stride = pixels.length >= count * 4 ? 4 : 3;

  const at = (x: number, y: number): Rgb | null => {
    const i = (y * w + x) * stride;
    if (stride === 4 && pixels[i + 3] < 128) return null;
    return { r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] };
  };

  // Sample on a regular lattice. A lattice (rather than a flat stride
  // through the buffer) keeps border and interior proportions honest.
  const step = Math.max(1, Math.floor(Math.sqrt(count / 24000)));
  const sampled: Rgb[] = [];
  const border: Rgb[] = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const colour = at(x, y);
      if (!colour) continue;
      sampled.push(colour);
      if (x < step * 2 || y < step * 2 || x >= w - step * 2 || y >= h - step * 2) {
        border.push(colour);
      }
    }
  }
  if (!sampled.length) sampled.push({ r: 242, g: 239, b: 233 }, { r: 20, g: 20, b: 20 });

  const clusters = medianCut(sampled, clamp(options.paletteSize ?? 8, 2, 16));

  // Background: the ground is what the edges are made of. Take the border
  // average and snap to the nearest palette cluster; fall back to the
  // dominant cluster when the border is busy (a full-bleed photograph).
  let background = clusters[0];
  if (border.length) {
    const avg = border.reduce(
      (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
      { r: 0, g: 0, b: 0 },
    );
    avg.r /= border.length;
    avg.g /= border.length;
    avg.b /= border.length;
    const nearest = [...clusters].sort(
      (a, b) => colourDistance(a.colour, avg) - colourDistance(b.colour, avg),
    )[0];
    // Only trust the border if it is reasonably uniform — its average
    // should actually resemble a colour that occurs.
    if (colourDistance(nearest.colour, avg) < 60) background = nearest;
  }

  const others = clusters.filter((c) => c !== background);
  // Ink: the colour that does the reading. Contrast against the ground,
  // tempered by share so a stray dark speck cannot win over the type.
  const ink =
    [...others].sort(
      (a, b) =>
        contrast(b.colour, background.colour) * Math.sqrt(b.share) -
        contrast(a.colour, background.colour) * Math.sqrt(a.share),
    )[0] ?? background;
  // Accent: the colour that argues. Saturation first, share as a
  // tiebreak, and it must be visibly distinct from ground and ink. A
  // monochrome piece honestly reports its ink as its accent.
  const accentCandidates = others.filter(
    (c) =>
      c !== ink &&
      colourDistance(c.colour, background.colour) > 80 &&
      colourDistance(c.colour, ink.colour) > 60 &&
      saturation(c.colour) > 0.12,
  );
  const accent =
    [...accentCandidates].sort(
      (a, b) =>
        saturation(b.colour) * (0.35 + Math.sqrt(b.share)) -
        saturation(a.colour) * (0.35 + Math.sqrt(a.share)),
    )[0] ?? ink;

  const palette = clusters.map((c) => toHex(c.colour));
  const backgroundHex = toHex(background.colour);
  const inkHex = toHex(ink.colour);
  const accentHex = toHex(accent.colour);

  // --- Texture ------------------------------------------------------------
  // Grain is high-frequency energy: how much a pixel disagrees with its
  // right and lower neighbours, normalised so flat vector work sits near
  // 0 and a photocopied gig poster pushes toward 1. Flatness is the
  // complement view — the share of neighbour pairs that barely differ.
  // Edge density counts pairs that differ a lot: type and rules.
  let gradientSum = 0;
  let gradientPairs = 0;
  let flatPairs = 0;
  let edgePairs = 0;
  const luminances: number[] = [];
  for (let y = 0; y < h - step; y += step) {
    for (let x = 0; x < w - step; x += step) {
      const here = at(x, y);
      if (!here) continue;
      luminances.push(luminance(here));
      for (const there of [at(x + step, y), at(x, y + step)]) {
        if (!there) continue;
        const diff = colourDistance(here, there) / 441; // ~max redmean distance
        gradientSum += diff;
        gradientPairs += 1;
        if (diff < 0.02) flatPairs += 1;
        if (diff > 0.18) edgePairs += 1;
      }
    }
  }
  const meanGradient = gradientPairs ? gradientSum / gradientPairs : 0;
  const grain = round(clamp(meanGradient * 6, 0, 1));
  const flatness = round(gradientPairs ? flatPairs / gradientPairs : 1);
  const edgeDensity = round(gradientPairs ? edgePairs / gradientPairs : 0);
  luminances.sort((a, b) => a - b);
  const percentile = (p: number) =>
    luminances.length ? luminances[Math.floor(p * (luminances.length - 1))] : 0;
  const contrastRange = round(clamp(percentile(0.95) - percentile(0.05), 0, 1));

  // --- Margins & whitespace, from where the ground stops ------------------
  // The bounding box of "not background" gives a first margin reading: a
  // poster that keeps its ink well inside the sheet says so here.
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let inkPixels = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const colour = at(x, y);
      if (!colour) continue;
      if (colourDistance(colour, background.colour) > 42) {
        inkPixels += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const sampledCount = Math.ceil(w / step) * Math.ceil(h / step);
  const whitespace = round(clamp(1 - inkPixels / Math.max(1, sampledCount), 0, 1));
  const marginRatio =
    inkPixels > 0 ? round(clamp(median([minX / w, (w - maxX) / w]), 0, 0.3), 4) : 0.08;

  const tokens = {
    // The contract shape (see ./types): RGB colours, a flat type scale,
    // texture as a single grain number.
    palette: clusters.map((c) => rgbOf(c.colour)),
    background: rgbOf(background.colour),
    ink: rgbOf(ink.colour),
    accent: rgbOf(accent.colour),
    spacingUnit: 8,
    typeScale: [...NEUTRAL_TYPE.sizes],
    alignment: 'left',
    gridColumns: 6,
    texture: grain,
    marginRatio,
    // Detail the contract has no slot for, kept alongside for the
    // playground and for mergeTokens consumers. Extra fields are
    // ignored by validateTokens, by design.
    paletteHex: palette,
    paletteWeights: clusters.map((c) => round(c.share, 4)),
    foreground: inkHex,
    backgroundHex,
    inkHex,
    accentHex,
    pairs: [{ background: backgroundHex, foreground: inkHex, accent: accentHex }],
    typeScaleDetail: { ...NEUTRAL_TYPE, sizes: [...NEUTRAL_TYPE.sizes] },
    alignmentWeights: { left: 1, center: 0, right: 0 },
    columns: 6,
    ruleWeight: 3,
    textureDetail: { grain, flatness, edgeDensity, contrast: contrastRange },
    grain,
    whitespace,
    density: round(1 - whitespace),
    blocksPerPoster: 5,
    blockKinds: {},
    sourceCount: 1,
  };
  return tokens as unknown as DesignTokens;
}

// ---------------------------------------------------------------------------
// Layout extraction
// ---------------------------------------------------------------------------

export interface PageSize {
  width: number;
  height: number;
}

/**
 * A measured box as extraction accepts it: the contract LayoutBox, or
 * the richer measured vocabulary (title/meta/caption/accent, with text
 * and size) that sample posters and hand measurements carry.
 */
export interface MeasuredBox {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  text?: string;
  size?: number;
  fontSize?: number;
  align?: string;
  shape?: string;
  pattern?: string;
}

type BoxLike = MeasuredBox;

/**
 * The spacing rhythm hiding in a set of measurements: the largest unit
 * that (nearly) every gap is a multiple of. A strict GCD collapses to 1
 * the moment one box sits a pixel off-grid, so candidates are scored by
 * how many gaps they explain within a pixel, and the largest unit that
 * explains at least 70% wins. That is the difference between "8px grid,
 * one optical nudge" and "no grid at all".
 */
function rhythmUnit(gaps: { gap: number; weight: number }[]): number {
  const usable = gaps
    .map(({ gap, weight }) => ({ gap: Math.round(gap), weight }))
    .filter(({ gap }) => gap >= 4);
  if (!usable.length) return 8;
  const totalWeight = usable.reduce((sum, g) => sum + g.weight, 0);
  // Design grids live on a short list of units. Scoring every integer
  // lets a 5px or 7px unit "explain" almost anything within a pixel,
  // which is numerology, not a rhythm. Among the classic units, prefer
  // the one explaining the most (weighted) gaps, with a mild prior
  // toward 8 — the unit most systems actually use — so ties break
  // toward the plausible grid instead of the largest divisor.
  let best = 8;
  let bestScore = -Infinity;
  for (const unit of [4, 6, 8, 10, 12, 16, 20, 24, 32]) {
    const explained = usable
      .filter(({ gap }) => {
        const remainder = gap % unit;
        return remainder <= 1 || unit - remainder <= 1;
      })
      .reduce((sum, g) => sum + g.weight, 0);
    const score = explained / totalWeight - 0.2 * Math.abs(Math.log2(unit / 8));
    if (score > bestScore) {
      bestScore = score;
      best = unit;
    }
  }
  return best;
}

/** Cluster near-equal numbers (type sizes, x-starts) within a tolerance. */
function clusterValues(
  values: number[],
  tolerance: number,
): { value: number; count: number }[] {
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: { value: number; count: number }[] = [];
  for (const value of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(value - last.value) <= tolerance) {
      last.value = (last.value * last.count + value) / (last.count + 1);
      last.count += 1;
    } else {
      clusters.push({ value, count: 1 });
    }
  }
  return clusters;
}

/**
 * Extract the structural half of a token set from measured boxes on one
 * page: spacing rhythm, type scale, alignment habit, margins, columns.
 * Returns a partial token set — colour and texture are not in the boxes,
 * so they are not invented here. Merge with pixel tokens via mergeTokens.
 */
export function extractTokensFromLayout(
  boxes: readonly MeasuredBox[],
  page: PageSize,
): Partial<DesignTokens> {
  const pageWidth = Math.max(1, page?.width ?? 600);
  const pageHeight = Math.max(1, page?.height ?? 800);
  const usable = (boxes ?? []).filter(
    (b) => b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.w > 0 && b.h > 0,
  ) as BoxLike[];
  if (!usable.length) return {};

  // --- Margins ------------------------------------------------------------
  const left = Math.min(...usable.map((b) => b.x));
  const top = Math.min(...usable.map((b) => b.y));
  const right = pageWidth - Math.max(...usable.map((b) => b.x + b.w));
  const bottom = pageHeight - Math.max(...usable.map((b) => b.y + b.h));
  // Full-bleed blocks (an accent panel edge to edge) are a choice, not a
  // margin; the margin is what the text keeps. Prefer text-ish boxes.
  const textBoxes = usable.filter((b) =>
    ['title', 'headline', 'body', 'caption', 'meta', 'subtitle', 'text'].includes(
      String(b.kind),
    ),
  );
  const marginSource = textBoxes.length ? textBoxes : usable;
  const marginLeft = Math.min(...marginSource.map((b) => b.x));
  const marginRight = pageWidth - Math.max(...marginSource.map((b) => b.x + b.w));
  const marginRatio = round(
    clamp(median([marginLeft, marginRight].filter((m) => m >= 0)) / pageWidth, 0, 0.3),
    4,
  );

  // --- Spacing rhythm -------------------------------------------------------
  // Gaps: between vertically stacked boxes, between side-by-side boxes,
  // and the margins themselves — all are places the rhythm shows.
  // Only nearest-neighbour gaps count. The distance from the title to
  // the caption is a consequence of everything between them, not a
  // spacing decision; counting it lets arbitrary sums vote on the grid.
  const gaps: { gap: number; weight: number }[] = [marginLeft, marginRight, top]
    .filter((g) => g >= 4)
    .map((gap) => ({ gap, weight: 2 }));
  const sideGaps: number[] = [];
  for (const a of usable) {
    let nearestBelow = Infinity;
    let nearestRight = Infinity;
    for (const b of usable) {
      if (a === b) continue;
      const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const yGap = b.y - (a.y + a.h);
      if (xOverlap > 0 && yGap >= 4 && yGap < nearestBelow) nearestBelow = yGap;
      const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      const xGap = b.x - (a.x + a.w);
      if (yOverlap > 0 && xGap >= 4 && xGap < nearestRight) nearestRight = xGap;
    }
    if (Number.isFinite(nearestBelow) && nearestBelow < pageHeight * 0.35) {
      gaps.push({ gap: nearestBelow, weight: 1 });
    }
    if (Number.isFinite(nearestRight) && nearestRight < pageWidth * 0.35) {
      gaps.push({ gap: nearestRight, weight: 1 });
      sideGaps.push(nearestRight);
    }
  }
  const spacingUnit = rhythmUnit(gaps);
  const medianGap = Math.round(median(gaps.map((g) => g.gap)));

  // --- Type scale -----------------------------------------------------------
  // Sizes come from an explicit size when measured, else from box height
  // over its line count — a two-line title 170px tall is ~76px type.
  const sizes: number[] = [];
  for (const box of textBoxes) {
    const explicit = box.size ?? box.fontSize;
    if (Number.isFinite(explicit) && (explicit as number) > 0) {
      sizes.push(explicit as number);
    } else if (box.text) {
      const lines = Math.max(1, String(box.text).split('\n').length);
      sizes.push(box.h / lines / 1.15);
    }
  }
  let typeScale = { ...NEUTRAL_TYPE, sizes: [...NEUTRAL_TYPE.sizes] };
  if (sizes.length) {
    // Read sizes by role where kinds are known. Pooling every size
    // flattens the scale: caption 11 and body 16 are different voices,
    // and a title three steps up is not one giant ratio.
    const roleSize = (kinds: string[]): number | undefined => {
      const found = textBoxes
        .filter((b) => kinds.includes(String(b.kind)))
        .map((b) => b.size ?? b.fontSize)
        .filter((v): v is number => Number.isFinite(v) && (v as number) > 0);
      return found.length ? median(found) : undefined;
    };
    const caption = roleSize(['caption', 'meta']);
    const bodyRole = roleSize(['body', 'text']);
    const subtitle = roleSize(['subtitle']);
    const titleRole = roleSize(['title', 'headline']);
    const base = Math.round(bodyRole ?? mode(sizes.map(Math.round)) ?? median(sizes));
    const ratios: number[] = [];
    if (caption && bodyRole && bodyRole > caption) ratios.push(bodyRole / caption);
    if (subtitle && bodyRole && subtitle > bodyRole) ratios.push(subtitle / bodyRole);
    if (titleRole && subtitle && titleRole > subtitle) {
      ratios.push(Math.sqrt(titleRole / subtitle));
    } else if (titleRole && bodyRole && titleRole > bodyRole) {
      ratios.push(Math.cbrt(titleRole / bodyRole));
    }
    if (!ratios.length) {
      const clusters = clusterValues(sizes, 2).map((c) => c.value);
      for (let i = 1; i < clusters.length; i += 1) {
        const ratio = clusters[i] / clusters[i - 1];
        if (ratio > 1.05) ratios.push(ratio > 2.2 ? Math.cbrt(ratio) : ratio);
      }
    }
    const ratio = round(clamp(ratios.length ? median(ratios) : 1.5, 1.12, 1.75), 3);
    typeScale = {
      base,
      ratio,
      sizes: [-1, 0, 1, 2, 3, 4].map((step) => Math.round(base * ratio ** step)),
    };
  }

  // --- Alignment habit ------------------------------------------------------
  // Judge each text box by which page feature it hugs: left margin, page
  // centre, or right margin. An explicit align field, when measured,
  // outranks geometry.
  const weights = { left: 0, center: 0, right: 0 };
  for (const box of textBoxes.length ? textBoxes : usable) {
    if (box.align && box.align in weights) {
      weights[box.align as keyof typeof weights] += 1;
      continue;
    }
    const centreOffset = Math.abs(box.x + box.w / 2 - pageWidth / 2);
    const leftOffset = Math.abs(box.x - marginLeft);
    const rightOffset = Math.abs(pageWidth - marginRight - (box.x + box.w));
    // A full-width box hugs everything; it votes for its text alignment
    // only via the explicit field, so geometry abstains.
    if (box.w > pageWidth * 0.85) continue;
    const nearest = Math.min(centreOffset, leftOffset, rightOffset);
    if (nearest === centreOffset && centreOffset < pageWidth * 0.06) weights.center += 1;
    else if (nearest === rightOffset) weights.right += 1;
    else weights.left += 1;
  }
  const voteTotal = weights.left + weights.center + weights.right;
  const alignmentWeights =
    voteTotal > 0
      ? {
          left: round(weights.left / voteTotal),
          center: round(weights.center / voteTotal),
          right: round(weights.right / voteTotal),
        }
      : { left: 1, center: 0, right: 0 };
  const dominant = (Object.entries(alignmentWeights).sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0] ?? 'left') as 'left' | 'center' | 'right';

  // --- Columns --------------------------------------------------------------
  // Distinct left edges inside the content area, clustered, suggest column
  // starts. The content width divided by the typical column pitch (the
  // GCD-ish rhythm of those starts) gives the count; clamp to sane grids.
  const contentWidth = pageWidth - marginLeft - marginRight;
  // Score each classic grid by how well block starts and widths land on
  // its column pitch, with a penalty per column: a 12-column grid can
  // "explain" almost any layout, which means it explains nothing. The
  // simplest grid that fits is the one the designer plausibly used.
  let columns = 6;
  let bestColumnScore = -Infinity;
  for (const candidate of [2, 3, 4, 6, 8, 12]) {
    const pitch = contentWidth / candidate;
    if (pitch < spacingUnit * 3) continue;
    let error = 0;
    let terms = 0;
    for (const box of usable) {
      // A full-measure box fits every grid and so votes for none.
      if (box.w > contentWidth * 0.92) continue;
      const startOffset = box.x - marginLeft;
      if (startOffset > spacingUnit && startOffset < contentWidth) {
        error += Math.abs(startOffset / pitch - Math.round(startOffset / pitch));
        terms += 1;
      }
      // Widths may fall a gutter short of a whole number of pitches.
      const widthInPitches = (box.w + spacingUnit * 2) / pitch;
      error += Math.abs(widthInPitches - Math.round(widthInPitches));
      terms += 1;
    }
    // Mild prior toward the classic six-column poster grid; a layout
    // with real column structure produces enough evidence to overrule it.
    const score =
      -(terms ? error / terms : 0.25) - 0.02 * Math.abs(Math.log2(candidate / 6));
    if (score > bestColumnScore) {
      bestColumnScore = score;
      columns = candidate;
    }
  }
  const gutter = Math.round(
    clamp(
      sideGaps.length ? median(sideGaps) : spacingUnit * 2,
      spacingUnit,
      spacingUnit * 4,
    ),
  );

  // --- Rhythm of kinds, rules, density --------------------------------------
  const blockKinds: Record<string, number> = {};
  for (const box of usable) {
    const kind = String(box.kind ?? 'block');
    blockKinds[kind] = (blockKinds[kind] ?? 0) + 1;
  }
  for (const kind of Object.keys(blockKinds)) {
    blockKinds[kind] = round(blockKinds[kind] / usable.length);
  }
  const ruleHeights = usable.filter((b) => b.kind === 'rule').map((b) => b.h);
  const covered =
    usable.reduce((sum, b) => sum + b.w * b.h, 0) / (pageWidth * pageHeight);

  const partial = {
    spacingUnit,
    typeScale: typeScale.sizes,
    // The contract's alignment has no 'right': a right-dominant or
    // genuinely split habit is reported as 'mixed' (generation may
    // choose), with the measured weights kept alongside.
    alignment:
      dominant === 'right' || alignmentWeights[dominant] < 0.6 ? 'mixed' : dominant,
    gridColumns: columns,
    marginRatio,
    // Measured detail beyond the contract slots.
    medianGap,
    margins: {
      left: Math.round(left),
      top: Math.round(top),
      right: Math.round(right),
      bottom: Math.round(bottom),
    },
    typeScaleDetail: typeScale,
    alignmentWeights,
    alignmentDominant: dominant,
    columns,
    gutter,
    columnGutter: gutter,
    ruleWeight: ruleHeights.length ? Math.round(median(ruleHeights)) : 3,
    blocksPerPoster: usable.length,
    blockKinds,
    density: round(clamp(covered, 0, 1)),
    whitespace: round(clamp(1 - covered, 0, 1)),
    sourceCount: 1,
  };
  return partial as unknown as Partial<DesignTokens>;
}

/**
 * Combine partial token sets into a full one: later sets win field by
 * field, nested typeScale/alignment/texture merge key by key. This is
 * how a pixel reading (colour, grain) and a layout reading (grid, type)
 * become one system without either overwriting the other's evidence.
 */
export function mergeTokens(
  base: Partial<DesignTokens>,
  ...overrides: Partial<DesignTokens>[]
): DesignTokens {
  const merged: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const override of overrides) {
    for (const [key, value] of Object.entries(override as Record<string, unknown>)) {
      if (value === undefined) continue;
      const existing = merged[key];
      if (
        existing &&
        value &&
        typeof existing === 'object' &&
        typeof value === 'object' &&
        !Array.isArray(existing) &&
        !Array.isArray(value)
      ) {
        merged[key] = { ...(existing as object), ...(value as object) };
      } else {
        merged[key] = value;
      }
    }
  }
  // Fill any holes with neutral defaults so generation never sees a gap.
  const defaults: Record<string, unknown> = {
    palette: [
      { r: 242, g: 239, b: 233 },
      { r: 20, g: 20, b: 20 },
      { r: 217, g: 35, b: 35 },
    ],
    background: { r: 242, g: 239, b: 233 },
    ink: { r: 20, g: 20, b: 20 },
    accent: { r: 217, g: 35, b: 35 },
    spacingUnit: 8,
    typeScale: [...NEUTRAL_TYPE.sizes],
    alignment: 'left',
    gridColumns: 6,
    texture: 0,
    marginRatio: 0.08,
  };
  for (const [key, value] of Object.entries(defaults)) {
    if (merged[key] === undefined) merged[key] = value;
  }
  return merged as unknown as DesignTokens;
}

// ---------------------------------------------------------------------------
// Corpus extraction
// ---------------------------------------------------------------------------

/**
 * One piece of a corpus: its pixels, its measured boxes, or both.
 * `width`/`height` are the pixel dimensions; `page` is the box
 * coordinate space (defaults to the pixel dimensions, then 600×800).
 */
export interface CorpusSource {
  pixels?: Uint8ClampedArray | Uint8Array | readonly number[];
  width?: number;
  height?: number;
  boxes?: readonly MeasuredBox[];
  page?: PageSize;
}

interface LayoutReading extends Partial<DesignTokens> {
  alignmentWeights?: { left: number; center: number; right: number };
  blockKinds?: Record<string, number>;
  blocksPerPoster?: number;
  ruleWeight?: number;
  gutter?: number;
  typeScaleDetail?: { base: number; ratio: number; sizes: number[] };
}

/** Stack RGBA/RGB sources into one tall image for a shared palette. */
function stackPixels(
  sources: { pixels: CorpusSource['pixels']; width: number; height: number }[],
): { pixels: Uint8ClampedArray; width: number; height: number } {
  const width = Math.max(...sources.map((s) => s.width));
  const height = sources.reduce((sum, s) => sum + s.height, 0);
  const stacked = new Uint8ClampedArray(width * height * 4);
  let top = 0;
  for (const source of sources) {
    const stride =
      (source.pixels?.length ?? 0) >= source.width * source.height * 4 ? 4 : 3;
    for (let y = 0; y < source.height; y += 1) {
      for (let x = 0; x < source.width; x += 1) {
        const from = (y * source.width + x) * stride;
        const to = ((top + y) * width + x) * 4;
        stacked[to] = source.pixels?.[from] ?? 0;
        stacked[to + 1] = source.pixels?.[from + 1] ?? 0;
        stacked[to + 2] = source.pixels?.[from + 2] ?? 0;
        stacked[to + 3] = stride === 4 ? (source.pixels?.[from + 3] ?? 255) : 255;
      }
    }
    top += source.height;
  }
  return { pixels: stacked, width, height };
}

/**
 * Compile a corpus — three to ten pieces from one identity — into one
 * token set. Colour comes from every source's pixels read together
 * (palette by area across the set, roles from the pooled reading),
 * structure from the measured boxes read piece by piece and combined
 * by median, so one eccentric poster cannot drag the margin or the
 * type scale with it. Colour pairings are kept per piece, inversions
 * included: a palette says red exists, pairings say red is the ground
 * exactly once.
 *
 * Sources may carry pixels, boxes, or both. A boxes-only corpus gets
 * neutral colour defaults from mergeTokens; a pixels-only corpus
 * keeps the neutral type scale. The returned tokens carry the usual
 * measured detail alongside the contract fields (pairs,
 * alignmentWeights, blockKinds, blocksPerPoster, ruleWeight, gutter,
 * typeScaleDetail, sourceCount).
 */
export function extractTokensFromCorpus(sources: readonly CorpusSource[]): DesignTokens {
  const pixelSources = sources.filter(
    (s) => s.pixels && (s.width ?? 0) > 0 && (s.height ?? 0) > 0,
  ) as { pixels: CorpusSource['pixels']; width: number; height: number }[];

  let pixelTokens: Partial<DesignTokens> = {};
  const pairs: { background: string; foreground: string; accent: string }[] = [];
  if (pixelSources.length) {
    const stacked = stackPixels(pixelSources);
    pixelTokens = extractTokensFromPixels(stacked.pixels, stacked.width, stacked.height);
    // Pairings are per piece: read each source's roles on its own so an
    // inverted poster keeps its pairing instead of being averaged away.
    const seen = new Set<string>();
    // Snap each piece's roles to the pooled palette, so ink measured as
    // #101010 on one poster and #141414 on another is one pairing, not
    // two near-identical ones.
    const palette = (pixelTokens as DesignTokens).palette ?? [];
    const snap = (colour: RGB): string => {
      let best = toHex(colour);
      let bestDistance = Infinity;
      for (const entry of palette) {
        const distance = colourDistance(colour, entry);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = toHex(entry);
        }
      }
      return best;
    };
    for (const source of pixelSources) {
      const own = extractTokensFromPixels(
        source.pixels as Uint8ClampedArray,
        source.width,
        source.height,
      );
      const pair = {
        background: snap(own.background),
        foreground: snap(own.ink),
        accent: snap(own.accent),
      };
      const key = `${pair.background}|${pair.foreground}|${pair.accent}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push(pair);
      }
    }
  }

  const readings = sources
    .filter((s) => s.boxes?.length)
    .map(
      (s) =>
        extractTokensFromLayout(
          s.boxes as readonly MeasuredBox[],
          s.page ?? { width: s.width ?? 600, height: s.height ?? 800 },
        ) as LayoutReading,
    );

  let layoutTokens: Partial<DesignTokens> = {};
  if (readings.length) {
    const weights = { left: 0, center: 0, right: 0 };
    const blockKinds: Record<string, number> = {};
    for (const reading of readings) {
      for (const side of ['left', 'center', 'right'] as const) {
        weights[side] += (reading.alignmentWeights?.[side] ?? 0) / readings.length;
      }
      for (const [kind, share] of Object.entries(reading.blockKinds ?? {})) {
        blockKinds[kind] = (blockKinds[kind] ?? 0) + share / readings.length;
      }
    }
    for (const side of ['left', 'center', 'right'] as const) {
      weights[side] = round(weights[side]);
    }
    for (const kind of Object.keys(blockKinds)) {
      blockKinds[kind] = round(blockKinds[kind] as number);
    }
    const dominant = (Object.entries(weights).sort((a, b) => b[1] - a[1])[0]?.[0] ??
      'left') as 'left' | 'center' | 'right';
    const scaleLength = Math.max(...readings.map((r) => r.typeScale?.length ?? 0));
    const typeScale = Array.from({ length: scaleLength }, (_, i) =>
      Math.round(
        median(
          readings.map(
            (r) => r.typeScale?.[Math.min(i, (r.typeScale?.length ?? 1) - 1)] ?? 16,
          ),
        ),
      ),
    );
    const gridColumns = Math.round(median(readings.map((r) => r.gridColumns ?? 6)));
    layoutTokens = {
      spacingUnit: Math.round(median(readings.map((r) => r.spacingUnit ?? 8))),
      typeScale,
      // Same rule as single-layout extraction: the contract has no
      // 'right', and a split habit is 'mixed' with weights alongside.
      alignment: dominant === 'right' || weights[dominant] < 0.6 ? 'mixed' : dominant,
      gridColumns,
      marginRatio: round(median(readings.map((r) => r.marginRatio ?? 0.08)), 4),
      alignmentWeights: weights,
      alignmentDominant: dominant,
      columns: gridColumns,
      blockKinds,
      blocksPerPoster: round(
        readings.reduce((sum, r) => sum + (r.blocksPerPoster ?? 0), 0) / readings.length,
        2,
      ),
      ruleWeight: Math.round(median(readings.map((r) => r.ruleWeight ?? 3))),
      gutter: Math.round(median(readings.map((r) => r.gutter ?? 16))),
      columnGutter: Math.round(median(readings.map((r) => r.gutter ?? 16))),
      typeScaleDetail: {
        base: Math.round(median(readings.map((r) => r.typeScaleDetail?.base ?? 16))),
        ratio: round(median(readings.map((r) => r.typeScaleDetail?.ratio ?? 1.5))),
        sizes: typeScale,
      },
    } as Partial<DesignTokens>;
  }

  const tokens = mergeTokens(pixelTokens, layoutTokens) as DesignTokens &
    Record<string, unknown>;
  if (pairs.length) tokens.pairs = pairs;
  tokens.sourceCount = sources.length;
  return tokens;
}
