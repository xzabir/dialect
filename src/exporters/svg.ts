// Standalone SVG exporter for a composition.
//
// The output carries everything it needs — background, blocks, patterns —
// and references nothing external. Text is XML-escaped and set in a
// generic font stack, so the file renders the same anywhere. Block order
// is preserved: it is the composition's z-order.

import { rgbToHex } from '../core/tokens';
import type { Composition, RGB } from '../core/types';

type UnknownRecord = Record<string, unknown>;

const FONT_STACK = 'Helvetica, Arial, sans-serif';
const SAFE_COLOR =
  /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\)|[a-z]+)$/i;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Trim float noise: 504.0000001 -> "504", 0.30000004 -> "0.3". */
function fmt(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isRGB(value: unknown): value is RGB {
  return (
    isRecord(value) &&
    typeof value['r'] === 'number' &&
    typeof value['g'] === 'number' &&
    typeof value['b'] === 'number'
  );
}

function color(value: unknown, fallback: string): string {
  if (isRGB(value)) return rgbToHex(value);
  return typeof value === 'string' && SAFE_COLOR.test(value.trim())
    ? value.trim()
    : fallback;
}

function textOf(block: UnknownRecord): string {
  const raw = block['text'] ?? block['content'] ?? block['label'];
  return typeof raw === 'string' ? raw : '';
}

function kindOf(block: UnknownRecord): string {
  const raw = block['kind'] ?? block['type'];
  return typeof raw === 'string' ? raw.toLowerCase() : 'block';
}

/**
 * Wrap text to a block width. Character width is estimated from the font
 * size — close enough for a poster, and honest about being an estimate.
 * Explicit line breaks are always honoured.
 */
function wrapText(
  text: string,
  width: number,
  fontSize: number,
  maxLines: number,
): string[] {
  const charWidth = fontSize * 0.56;
  const maxChars = Math.max(1, Math.floor(width / charWidth));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      if (!line) {
        line = word;
      } else if (line.length + 1 + word.length <= maxChars) {
        line = `${line} ${word}`;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, Math.max(1, maxLines));
}

function patternDef(name: string, ink: string): string {
  const id = `dialect-pattern-${name}`;
  if (name === 'dots') {
    return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.5" fill="${ink}"/></pattern>`;
  }
  if (name === 'bars') {
    return `<pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="8" height="18" fill="${ink}"/></pattern>`;
  }
  // Diagonal is the default texture.
  return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="14" fill="${ink}"/></pattern>`;
}

interface Palette {
  background: string;
  foreground: string;
  accent: string;
}

function blockSvg(block: UnknownRecord, palette: Palette): string {
  const kind = kindOf(block);
  const x = num(block['x'], 0);
  const y = num(block['y'], 0);
  const w = Math.max(0, num(block['w'] ?? block['width'], 0));
  const h = Math.max(0, num(block['h'] ?? block['height'], 0));
  const text = textOf(block);
  const onAccent = block['onAccent'] === true;
  const ink = color(
    block['fill'] ?? block['color'],
    onAccent ? palette.background : palette.foreground,
  );
  const opacity = num(block['opacity'], 1);
  const opacityAttr = opacity < 1 ? ` opacity="${fmt(Math.max(0, opacity))}"` : '';
  const rotation = num(block['rotate'] ?? block['rotation'], 0);
  const transform = rotation
    ? ` transform="rotate(${fmt(rotation)} ${fmt(x + w / 2)} ${fmt(y + h / 2)})"`
    : '';

  const isTextKind = [
    'headline',
    'title',
    'body',
    'caption',
    'meta',
    'text',
    'subtitle',
  ].includes(kind);
  if (text && (isTextKind || kind === 'block')) {
    const fontSize = Math.max(1, num(block['size'] ?? block['fontSize'], 16));
    const lineHeight =
      fontSize *
      num(block['lineHeight'], kind === 'headline' || kind === 'title' ? 1.05 : 1.35);
    const alignRaw = block['align'] ?? block['textAlign'];
    const align = alignRaw === 'center' || alignRaw === 'right' ? alignRaw : 'left';
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const textX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    const weight =
      block['weight'] ??
      block['fontWeight'] ??
      (kind === 'headline' || kind === 'title'
        ? 700
        : kind === 'meta' || kind === 'caption'
          ? 600
          : 400);
    const spacing =
      kind === 'meta' || kind === 'caption'
        ? ` letter-spacing="${fmt(fontSize * 0.08)}"`
        : '';
    const maxLines = h > 0 ? Math.floor(h / lineHeight) + 1 : 100;
    const lines = wrapText(text, w || fontSize * 10, fontSize, maxLines);
    const tspans = lines
      .map(
        (line, index) =>
          `<tspan x="${fmt(textX)}" dy="${index === 0 ? 0 : fmt(lineHeight)}">${escapeXml(line)}</tspan>`,
      )
      .join('');
    return (
      `<text x="${fmt(textX)}" y="${fmt(y + fontSize)}" font-family="${FONT_STACK}" ` +
      `font-size="${fmt(fontSize)}" font-weight="${escapeXml(String(weight))}" ` +
      `fill="${ink}" text-anchor="${anchor}"${spacing}${opacityAttr}${transform}>${tspans}</text>`
    );
  }

  const shape = typeof block['shape'] === 'string' ? block['shape'].toLowerCase() : '';
  const fill =
    kind === 'accent'
      ? color(block['fill'] ?? block['color'], palette.accent)
      : kind === 'image'
        ? color(block['fill'] ?? block['color'], palette.accent)
        : ink;

  if (shape === 'circle' || shape === 'ellipse') {
    return (
      `<ellipse cx="${fmt(x + w / 2)}" cy="${fmt(y + h / 2)}" rx="${fmt(w / 2)}" ` +
      `ry="${fmt(h / 2)}" fill="${fill}"${opacityAttr}${transform}/>`
    );
  }

  const radius = Math.max(0, num(block['radius'] ?? block['rx'], 0));
  const radiusAttr = radius ? ` rx="${fmt(radius)}"` : '';
  const rect =
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"` +
    `${radiusAttr} fill="${fill}"${opacityAttr}${transform}/>`;

  const pattern =
    typeof block['pattern'] === 'string' ? block['pattern'].toLowerCase() : '';
  if (kind === 'image' && pattern) {
    const name = ['diagonal', 'dots', 'bars'].includes(pattern) ? pattern : 'diagonal';
    return (
      `${rect}<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" ` +
      `fill="url(#dialect-pattern-${name})"${opacityAttr}${transform}/>`
    );
  }
  return rect;
}

/**
 * Export a composition as a standalone SVG document.
 *
 * Reads the composition contract — width/height, an RGB background and
 * elements of { kind, x, y, w, h, text?, color, fontSize?, align? } —
 * and tolerates the older block spellings. Missing fields fall back to
 * a 600x800 page.
 */
export function exportSVG(composition: Composition): string {
  const root = (composition ?? {}) as unknown as UnknownRecord;
  const width = Math.max(1, num(root['width'], 600));
  const height = Math.max(1, num(root['height'], 800));
  const palette: Palette = {
    background: color(root['background'], '#f2efe9'),
    foreground: color(root['foreground'], '#141414'),
    accent: color(root['accent'], '#d92323'),
  };
  const rawBlocks = root['blocks'] ?? root['elements'] ?? root['layers'];
  const blocks = Array.isArray(rawBlocks) ? rawBlocks.filter(isRecord) : [];

  const patterns = new Set<string>();
  for (const block of blocks) {
    if (kindOf(block) === 'image' && typeof block['pattern'] === 'string') {
      const name = block['pattern'].toLowerCase();
      patterns.add(['diagonal', 'dots', 'bars'].includes(name) ? name : 'diagonal');
    }
  }
  const defs = patterns.size
    ? `<defs>${[...patterns]
        .sort()
        .map((name) => patternDef(name, palette.foreground))
        .join('')}</defs>`
    : '';

  const titleRaw = root['name'] ?? root['title'] ?? root['id'];
  const title =
    typeof titleRaw === 'string' && titleRaw
      ? titleRaw
      : typeof root['seed'] === 'number'
        ? `Dialect composition ${root['seed']}`
        : 'Dialect composition';

  const body = blocks.map((block) => blockSvg(block, palette)).join('\n  ');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" ` +
      `viewBox="0 0 ${fmt(width)} ${fmt(height)}" role="img">`,
    `  <title>${escapeXml(title)}</title>`,
    ...(defs ? [`  ${defs}`] : []),
    `  <rect width="${fmt(width)}" height="${fmt(height)}" fill="${palette.background}"/>`,
    ...(body ? [`  ${body}`] : []),
    '</svg>',
    '',
  ].join('\n');
}
