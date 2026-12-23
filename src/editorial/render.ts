// Rendering for the editorial playground: layout objects -> canvas and SVG.
//
// Layouts live in a fixed 600x800 coordinate space (see ../index). Everything
// here scales from that space, so a wall thumbnail, a lightbox poster and a
// print-size PNG are the same drawing at different sizes. Generated posters
// export through the core exportSVG; layoutToSVG here covers source posters,
// which have blocks but no Composition.

export interface Block {
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  size?: number;
  align?: string;
  shape?: string;
  pattern?: string;
  onAccent?: boolean;
  /** Explicit fill/text colour, when the generator set one per block. */
  color?: string;
}

export interface Layout {
  background: string;
  foreground: string;
  accent: string;
  margin?: number;
  titleSize?: number;
  bodySize?: number;
  align?: string;
  width: number;
  height: number;
  template?: number;
  seed?: string;
  name?: string;
  blocks: Block[];
}

export interface DialectSystem {
  palette: string[];
  pairs: { background: string; foreground: string; accent: string }[];
  spacingUnit: number;
  marginRatio: number;
  typeScale: { base: number; ratio: number; sizes: number[] };
  alignment: { dominant: string; weights: Record<string, number> };
  columns: number;
  ruleWeight: number;
  blocksPerPoster: number;
  blockKinds: Record<string, number>;
  sourceCount: number;
}

export const FONT_STACK = '"Helvetica Neue", Helvetica, Arial, sans-serif';

export function luminance(hex: string): number {
  const value = String(hex || '#141414').replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Readable ink on top of an accent field. */
export function inkOn(colour: string): string {
  return luminance(colour) < 0.45 ? '#f7f5f0' : '#141414';
}

function blockColour(layout: Layout, block: Block): string {
  if (block.color) return block.color;
  if (block.onAccent) return inkOn(layout.accent);
  if (block.kind === 'meta') return layout.accent;
  return layout.foreground;
}

function isLabel(block: Block): boolean {
  return block.kind === 'caption' || block.kind === 'meta';
}

function blockText(block: Block): string {
  const text = String(block.text ?? '');
  return isLabel(block) ? text.toUpperCase() : text;
}

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

function wrapMeasured(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of String(text).split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      const candidate = `${line} ${word}`;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  block: Block,
  scale: number,
  ink: string,
): void {
  const x = block.x * scale;
  const y = block.y * scale;
  const w = block.w * scale;
  const h = block.h * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  if (block.pattern === 'dots') {
    const step = 22 * scale;
    for (let cy = y + step / 2; cy < y + h; cy += step) {
      for (let cx = x + step / 2; cx < x + w; cx += step) {
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (block.pattern === 'bars') {
    const step = 26 * scale;
    for (let bx = x; bx < x + w; bx += step) ctx.fillRect(bx, y, 9 * scale, h);
  } else {
    ctx.lineWidth = 7 * scale;
    const step = 30 * scale;
    for (let offset = -h; offset < w + h; offset += step) {
      ctx.beginPath();
      ctx.moveTo(x + offset, y + h);
      ctx.lineTo(x + offset + h, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Draw one layout onto a canvas sized to the poster's 3:4 ratio. */
export function drawLayout(canvas: HTMLCanvasElement, layout: Layout): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / (layout.width || 600);
  ctx.fillStyle = layout.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const block of layout.blocks || []) {
    const x = block.x * scale;
    const y = block.y * scale;
    const w = block.w * scale;
    const h = block.h * scale;

    if (block.kind === 'rule') {
      ctx.fillStyle = block.color ?? layout.accent;
      ctx.fillRect(x, y, w, Math.max(1.5, h));
      continue;
    }
    if (block.kind === 'accent') {
      ctx.fillStyle = block.color ?? layout.accent;
      if (block.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, w, h);
      }
      continue;
    }
    if (block.kind === 'image') {
      ctx.fillStyle = block.color ?? layout.accent;
      ctx.fillRect(x, y, w, h);
      drawPattern(ctx, block, scale, layout.background);
      continue;
    }

    const size = (block.size ?? 16) * scale;
    const title = block.kind === 'title';
    const label = isLabel(block);
    ctx.fillStyle = blockColour(layout, block);
    ctx.font = `${title ? 800 : label ? 700 : 400} ${size}px ${FONT_STACK}`;
    try {
      (ctx as unknown as { letterSpacing: string }).letterSpacing = label
        ? `${1.6 * scale}px`
        : title
          ? `${-0.8 * scale}px`
          : '0px';
    } catch {
      /* older canvas implementations */
    }
    ctx.textBaseline = 'top';
    const lineHeight = size * (title ? 1.02 : label ? 1.3 : 1.45);
    const maxLines = Math.max(1, Math.floor((block.h * scale) / lineHeight));
    const lines = wrapMeasured(ctx, blockText(block), w).slice(0, maxLines);
    const align = block.align ?? layout.align ?? 'left';
    ctx.textAlign = (
      align === 'center' || align === 'right' ? align : 'left'
    ) as CanvasTextAlign;
    const textX = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    lines.forEach((line, i) => ctx.fillText(line, textX, y + i * lineHeight));
    try {
      (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
    } catch {
      /* older canvas implementations */
    }
  }
}

// ---------------------------------------------------------------------------
// SVG export (fallback exporter)
// ---------------------------------------------------------------------------

const escapeXml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Rough advance width per character, as a fraction of font size. */
function charFactor(block: Block): number {
  if (block.kind === 'title') return 0.6;
  if (isLabel(block)) return 0.72; // includes the letterspacing
  return 0.5;
}

function wrapEstimated(block: Block): string[] {
  const size = block.size ?? 16;
  const perLine = Math.max(4, Math.floor(block.w / (size * charFactor(block))));
  const lines: string[] = [];
  for (const paragraph of blockText(block).split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let line = words[0];
    for (const word of words.slice(1)) {
      if (`${line} ${word}`.length <= perLine) line = `${line} ${word}`;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  const lineHeight = size * (block.kind === 'title' ? 1.02 : isLabel(block) ? 1.3 : 1.45);
  return lines.slice(0, Math.max(1, Math.floor(block.h / lineHeight)));
}

function patternDef(id: string, pattern: string, ink: string): string {
  if (pattern === 'dots') {
    return `<pattern id="${id}" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="3.2" fill="${ink}"/></pattern>`;
  }
  if (pattern === 'bars') {
    return `<pattern id="${id}" width="26" height="10" patternUnits="userSpaceOnUse"><rect width="9" height="10" fill="${ink}"/></pattern>`;
  }
  return `<pattern id="${id}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="30" fill="${ink}"/></pattern>`;
}

/** Serialise one layout as a standalone SVG document. */
export function layoutToSVG(layout: Layout): string {
  const width = layout.width || 600;
  const height = layout.height || 800;
  const defs: string[] = [];
  const body: string[] = [
    `<rect width="${width}" height="${height}" fill="${escapeXml(layout.background)}"/>`,
  ];

  (layout.blocks || []).forEach((block, index) => {
    if (block.kind === 'rule') {
      body.push(
        `<rect x="${block.x}" y="${block.y}" width="${block.w}" height="${Math.max(1.5, block.h)}" fill="${escapeXml(block.color ?? layout.accent)}"/>`,
      );
      return;
    }
    if (block.kind === 'accent') {
      body.push(
        block.shape === 'circle'
          ? `<circle cx="${block.x + block.w / 2}" cy="${block.y + block.h / 2}" r="${Math.min(block.w, block.h) / 2}" fill="${escapeXml(block.color ?? layout.accent)}"/>`
          : `<rect x="${block.x}" y="${block.y}" width="${block.w}" height="${block.h}" fill="${escapeXml(block.color ?? layout.accent)}"/>`,
      );
      return;
    }
    if (block.kind === 'image') {
      const id = `dialect-pattern-${index}`;
      defs.push(patternDef(id, block.pattern || 'diagonal', layout.background));
      body.push(
        `<rect x="${block.x}" y="${block.y}" width="${block.w}" height="${block.h}" fill="${escapeXml(block.color ?? layout.accent)}"/>`,
        `<rect x="${block.x}" y="${block.y}" width="${block.w}" height="${block.h}" fill="url(#${id})"/>`,
      );
      return;
    }

    const size = block.size ?? 16;
    const title = block.kind === 'title';
    const label = isLabel(block);
    const lineHeight = size * (title ? 1.02 : label ? 1.3 : 1.45);
    const align = block.align ?? layout.align ?? 'left';
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const textX =
      align === 'center'
        ? block.x + block.w / 2
        : align === 'right'
          ? block.x + block.w
          : block.x;
    const tspans = wrapEstimated(block)
      .map(
        (line, i) =>
          `<tspan x="${textX}" dy="${i === 0 ? size * 0.82 : lineHeight}">${escapeXml(line)}</tspan>`,
      )
      .join('');
    body.push(
      `<text x="${textX}" y="${block.y}" font-family="${escapeXml(FONT_STACK)}" font-size="${size}" ` +
        `font-weight="${title ? 800 : label ? 700 : 400}" letter-spacing="${label ? 1.6 : title ? -0.8 : 0}" ` +
        `text-anchor="${anchor}" fill="${escapeXml(blockColour(layout, block))}">${tspans}</text>`,
    );
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    ...body,
    '</svg>',
    '',
  ].join('\n');
}
