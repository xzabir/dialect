// Dialect — editorial playground.
//
// The page is a specimen sheet, not a control panel: the source posters hang
// on a wall, the extracted system is inspected token by token, the words are
// typed straight into the specimen, and twelve compositions answer below.
//
// Everything computational comes from ../index: extractTokensFromCorpus
// compiles the wall into tokens, generateCompositions sets the words in
// that system, and exportCSSVariables / exportSVG write the result out.
// render.ts only draws — canvas posters for the wall and grid, and an SVG
// for source posters, which have no Composition to export.

import {
  SAMPLE_POSTERS,
  exportCSSVariables,
  exportSVG,
  extractTokensFromCorpus,
  generateCompositions,
  renderSamplePixels,
  rgbToHex,
  type Composition,
  type CorpusSource,
  type DesignTokens,
  type MeasuredBox,
  type SamplePoster,
} from '../index';
import { drawLayout, layoutToSVG, type DialectSystem, type Layout } from './render';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fileSlug = (value: string): string =>
  value
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'dialect';

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function downloadText(text: string, filename: string, type: string): void {
  downloadBlob(new Blob([text], { type }), filename);
}

async function copyText(text: string, what: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  setStatus(`Copied <strong>${escapeHtml(what)}</strong>.`);
}

function setStatus(html: string): void {
  $('status').innerHTML = html;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface SourcePoster extends Layout {
  name: string;
  /** Object URL when the source is an uploaded image. */
  imageUrl?: string;
  /** What extraction reads: pixels for colour, boxes for structure. */
  corpus: CorpusSource;
}

/**
 * The compiled tokens, with the measured detail extraction keeps
 * alongside the contract fields. The inspector reads the detail;
 * generation and the exporters read the whole object.
 */
interface CompiledTokens extends DesignTokens {
  pairs?: { background: string; foreground: string; accent: string }[];
  alignmentWeights?: { left: number; center: number; right: number };
  blockKinds?: Record<string, number>;
  blocksPerPoster?: number;
  ruleWeight?: number;
  gutter?: number;
  typeScaleDetail?: { base: number; ratio: number; sizes: number[] };
  sourceCount?: number;
}

let sources: SourcePoster[] = [];
let usingSamples = true;
let tokens: CompiledTokens | null = null;
let system: DialectSystem | null = null;
let compositions: Composition[] = [];
let layouts: Layout[] = [];
/** Everything the lightbox can walk through: sources first, then generated. */
let lightboxSet: {
  layout: Layout;
  caption: string;
  composition?: Composition;
}[] = [];
let lightboxIndex = -1;

// ---------------------------------------------------------------------------
// Adapting the core's shapes for the page. Tokens are RGB and flat; the
// inspector wants hex and a type-scale summary. Compositions are elements;
// the canvas renderer wants blocks with the richer kind vocabulary, which
// generation keeps alongside as `blocks`.
// ---------------------------------------------------------------------------

function normaliseSystem(compiled: CompiledTokens): DialectSystem {
  const palette = compiled.palette.map(rgbToHex);
  const background = rgbToHex(compiled.background);
  const foreground = rgbToHex(compiled.ink);
  const accent = rgbToHex(compiled.accent);
  const pairs = compiled.pairs?.length
    ? compiled.pairs
    : [{ background, foreground, accent }];
  const sizes = [...compiled.typeScale].sort((a, b) => a - b);
  const detail = compiled.typeScaleDetail;
  const weights = compiled.alignmentWeights ?? {
    left: compiled.alignment === 'left' ? 1 : 0.6,
    center: compiled.alignment === 'center' ? 1 : 0.25,
    right: compiled.alignment === 'mixed' ? 0.15 : 0,
  };
  const dominant = Object.entries(weights).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'left';
  return {
    palette: palette.length ? palette : [background, foreground, accent],
    pairs,
    spacingUnit: compiled.spacingUnit,
    marginRatio: compiled.marginRatio,
    typeScale: {
      base: detail?.base ?? sizes[Math.min(1, sizes.length - 1)] ?? 16,
      ratio:
        detail?.ratio ??
        (sizes.length > 1 ? Math.round((sizes[1] / sizes[0]) * 1000) / 1000 : 1.5),
      sizes,
    },
    alignment: { dominant, weights: { ...weights } },
    columns: compiled.gridColumns,
    ruleWeight: compiled.ruleWeight ?? 3,
    blocksPerPoster: compiled.blocksPerPoster ?? 5,
    blockKinds: compiled.blockKinds ?? {},
    sourceCount: compiled.sourceCount ?? sources.length,
  };
}

interface CompositionDetail {
  blocks?: {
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
  }[];
  foreground?: { r: number; g: number; b: number };
  accent?: { r: number; g: number; b: number };
  margin?: number;
  align?: string;
  template?: string;
  seedLabel?: string;
  titleSize?: number;
  bodySize?: number;
}

function layoutFromComposition(composition: Composition): Layout {
  const detail = composition as Composition & CompositionDetail;
  const blocks = detail.blocks?.length
    ? detail.blocks.map((block) => ({ ...block }))
    : composition.elements.map((element) => ({
        kind: element.kind === 'headline' ? 'title' : element.kind,
        x: element.x,
        y: element.y,
        w: element.w,
        h: element.h,
        text: element.text,
        size: element.fontSize,
        align: element.align,
        color: rgbToHex(element.color),
      }));
  const titleBlock = blocks.find((b) => b.kind === 'title');
  return {
    background: rgbToHex(composition.background),
    foreground: detail.foreground ? rgbToHex(detail.foreground) : '#141414',
    accent: detail.accent ? rgbToHex(detail.accent) : '#d92323',
    margin: detail.margin,
    titleSize: detail.titleSize ?? titleBlock?.size,
    bodySize: detail.bodySize,
    align: detail.align,
    width: composition.width,
    height: composition.height,
    template: undefined,
    seed: detail.seedLabel ?? String(composition.seed),
    blocks,
  };
}

function layoutFromSample(poster: SamplePoster): SourcePoster {
  const rendered = renderSamplePixels(poster);
  return {
    name: poster.name,
    background: poster.background,
    foreground: poster.foreground,
    accent: poster.accent,
    margin: poster.margin,
    align: poster.align,
    width: poster.width,
    height: poster.height,
    blocks: poster.blocks.map((block) => ({ ...block })),
    corpus: {
      pixels: rendered.pixels,
      width: rendered.width,
      height: rendered.height,
      boxes: poster.blocks as MeasuredBox[],
      page: { width: poster.width, height: poster.height },
    },
  };
}

// ---------------------------------------------------------------------------
// Compile + generate, straight from the core.
// ---------------------------------------------------------------------------

function extract(posters: SourcePoster[]): DialectSystem {
  tokens = extractTokensFromCorpus(posters.map((p) => p.corpus));
  return normaliseSystem(tokens);
}

function generate(): Layout[] {
  if (!tokens) return [];
  const headline = $('headline').textContent?.trim().slice(0, 60) || 'Untitled';
  const body = $('body').textContent?.trim().slice(0, 320) || '';
  const seed = ($('seed') as HTMLInputElement).value.trim() || 'dialect';
  compositions = generateCompositions(
    tokens,
    { headline, body, caption: 'OPEN DAILY 10–18', meta: 'No. 01 — SERIES' },
    { seed, count: 12 },
  );
  return compositions.map(layoutFromComposition);
}

function svgFor(layout: Layout, composition?: Composition): string {
  // Generated posters export through the core exporter; source posters
  // have no Composition, so the renderer's SVG is the honest route.
  return composition ? exportSVG(composition) : layoutToSVG(layout);
}

function cssFor(): string {
  return tokens ? exportCSSVariables(tokens) : '';
}

// ---------------------------------------------------------------------------
// 01 — the poster wall
// ---------------------------------------------------------------------------

function renderWall(): void {
  const wall = $('wall');
  wall.innerHTML = '';
  sources.forEach((poster, index) => {
    const figure = document.createElement('figure');
    figure.tabIndex = 0;
    figure.setAttribute('role', 'button');
    figure.setAttribute('aria-label', `Enlarge source poster ${poster.name}`);
    if (poster.imageUrl) {
      const img = document.createElement('img');
      img.src = poster.imageUrl;
      img.alt = `Uploaded poster: ${poster.name}`;
      figure.append(img);
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = 360;
      canvas.height = 480;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Source poster: ${poster.name}`);
      drawLayout(canvas, poster);
      figure.append(canvas);
    }
    const caption = document.createElement('figcaption');
    caption.textContent = `${String(index + 1).padStart(2, '0')} — ${poster.name}`;
    caption.title = poster.name;
    figure.append(caption);
    const open = () => openLightbox(index);
    figure.addEventListener('click', open);
    figure.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    wall.append(figure);
  });
  $('source-note').textContent = usingSamples
    ? 'Six posters, one exhibition series'
    : `${sources.length} uploaded poster${sources.length === 1 ? '' : 's'} — your set, your system`;
  $('masthead-source').textContent = usingSamples
    ? 'Est. from six posters'
    : `Est. from ${sources.length} uploaded poster${sources.length === 1 ? '' : 's'}`;
  ($('restore-samples') as HTMLButtonElement).hidden = usingSamples;
}

// ---------------------------------------------------------------------------
// 02 — token inspector
// ---------------------------------------------------------------------------

function tokenCard(title: string, inner: string): string {
  return `<div class="token"><h3>${escapeHtml(title)}</h3>${inner}</div>`;
}

function renderTokens(sys: DialectSystem): void {
  const swatches = sys.palette
    .map(
      (colour) => `
      <button class="swatch" type="button" data-hex="${escapeHtml(colour)}"
              title="Copy ${escapeHtml(colour)}" aria-label="Copy ${escapeHtml(colour)}">
        <span class="chip" style="background:${escapeHtml(colour)}"></span>
        <span class="hex">${escapeHtml(colour)}</span>
      </button>`,
    )
    .join('');

  const pairs = sys.pairs
    .slice(0, 4)
    .map(
      (pair) => `
      <div class="pair-row">
        <span class="pair-chip" style="background:${escapeHtml(pair.background)};color:${escapeHtml(pair.foreground)}">Aa</span>
        <span class="pair-accent" style="background:${escapeHtml(pair.accent)}" title="accent ${escapeHtml(pair.accent)}"></span>
      </div>`,
    )
    .join('');

  const tickGap = Math.max(6, sys.spacingUnit);
  const ticks = Array.from(
    { length: 14 },
    (_, i) =>
      `<i class="${i % 4 === 0 ? 'major' : ''}" style="margin-right:${tickGap - 2}px"></i>`,
  ).join('');

  const marginPct = Math.round(sys.marginRatio * 1000) / 10;
  const inset = Math.min(30, Math.max(4, sys.marginRatio * 92));
  const marginDiagram = `
    <div class="margin-diagram" aria-hidden="true">
      <span class="margin-inner" style="inset:${inset * 1.33}px ${inset}px"></span>
      <span class="margin-block" style="left:${inset}px;top:${inset * 1.33 + 6}px;width:38px"></span>
      <span class="margin-block" style="left:${inset}px;top:${inset * 1.33 + 20}px;width:24px;background:var(--red)"></span>
    </div>`;

  const scaleLines = [...sys.typeScale.sizes]
    .reverse()
    .slice(0, 4)
    .map(
      (size) => `
      <div class="scale-line">
        <span class="px">${size}px</span>
        <span class="aa" style="font-size:${Math.min(size, 46)}px">Aa</span>
      </div>`,
    )
    .join('');

  const alignRows = Object.entries(sys.alignment.weights)
    .map(
      ([name, weight]) => `
      <div class="align-row ${name === sys.alignment.dominant ? 'dominant' : ''}">
        <span>${escapeHtml(name)}</span>
        <span class="align-bar"><i style="width:${Math.round(weight * 100)}%"></i></span>
        <span class="pct">${Math.round(weight * 100)}%</span>
      </div>`,
    )
    .join('');

  const rhythm = Object.entries(sys.blockKinds)
    .sort((a, b) => b[1] - a[1])
    .map(([kind, weight]) => `${escapeHtml(kind)} ${Math.round(weight * 100)}%`)
    .join(' · ');

  $('tokens').innerHTML = [
    tokenCard(
      'Palette — by use',
      `<div class="swatches">${swatches}</div>
       <p class="sub">Backgrounds count double; they cover the most ground.</p>`,
    ),
    tokenCard(
      'Colour behaviour',
      `${pairs}
       <p class="sub">${sys.pairs.length} ground / ink / accent pairing${sys.pairs.length === 1 ? '' : 's'} the set actually used — inversions kept, not averaged away.</p>`,
    ),
    tokenCard(
      'Spacing unit',
      `<div class="ruler" aria-hidden="true">${ticks}</div>
       <div class="value">${sys.spacingUnit}<small> px</small></div>
       <p class="sub">Every margin and gap in the set is a multiple of this.</p>`,
    ),
    tokenCard(
      'Margin',
      `${marginDiagram}
       <div class="value">${marginPct}<small> % of width</small></div>
       <p class="sub">A ratio, not a pixel count, so the confidence survives at any size.</p>`,
    ),
    tokenCard(
      'Type scale',
      `${scaleLines}
       <p class="sub">Base ${sys.typeScale.base}px, each step ×${sys.typeScale.ratio} — ${sys.typeScale.sizes.join(' · ')}.</p>`,
    ),
    tokenCard(
      'Alignment habits',
      `${alignRows}
       <p class="sub">Mostly <strong>${escapeHtml(sys.alignment.dominant)}</strong> — a habit with weights, not a verdict.</p>`,
    ),
    tokenCard(
      'Grid & rules',
      `<div class="value">${sys.columns}<small> columns</small></div>
       <p class="sub">Rules drawn at ${sys.ruleWeight}px. The accent is kept on a short leash.</p>`,
    ),
    tokenCard(
      'Block rhythm',
      `<div class="value">${sys.blocksPerPoster}<small> blocks</small></div>
       <p class="sub">${rhythm || 'Measured from the source set.'}</p>
       <p class="sub">Compiled from ${sys.sourceCount} poster${sys.sourceCount === 1 ? '' : 's'}.</p>`,
    ),
  ].join('');

  $('tokens')
    .querySelectorAll<HTMLButtonElement>('.swatch')
    .forEach((swatch) =>
      swatch.addEventListener(
        'click',
        () => void copyText(swatch.dataset.hex ?? '', swatch.dataset.hex ?? ''),
      ),
    );

  $('css-preview').textContent = cssFor();
}

// ---------------------------------------------------------------------------
// 04 — twelve compositions
// ---------------------------------------------------------------------------

function renderGrid(): void {
  const grid = $('grid');
  grid.innerHTML = '';
  layouts.forEach((layout, index) => {
    const item = document.createElement('div');
    item.className = 'poster';
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.setAttribute('aria-label', `Enlarge composition ${index + 1}`);
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Generated composition ${index + 1}`);
    drawLayout(canvas, layout);
    const meta = document.createElement('div');
    meta.className = 'meta-line';
    meta.innerHTML =
      `<span class="no">No. ${String(index + 1).padStart(2, '0')}</span>` +
      `<span>${escapeHtml(layout.align ?? 'left')} · ${layout.titleSize ?? ''}px title</span>`;
    item.append(canvas, meta);
    const open = () => openLightbox(sources.length + index);
    item.addEventListener('click', open);
    item.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    grid.append(item);
  });
}

function refreshLightboxSet(): void {
  lightboxSet = [
    ...sources.map((poster, i) => ({
      layout: poster as Layout,
      caption: `Source ${String(i + 1).padStart(2, '0')} — ${poster.name}`,
    })),
    ...layouts.map((layout, i) => ({
      layout,
      composition: compositions[i],
      caption:
        `No. ${String(i + 1).padStart(2, '0')} · seed ${($('seed') as HTMLInputElement).value.trim() || 'dialect'}` +
        ` · ${layout.align ?? 'left'} · margin ${layout.margin ?? '—'}px`,
    })),
  ];
}

function regenerate(): void {
  layouts = generate();
  renderGrid();
  refreshLightboxSet();
}

function compileAndRender(message?: string): void {
  system = extract(sources);
  renderWall();
  renderTokens(system);
  regenerate();
  if (message) setStatus(message);
}

// ---------------------------------------------------------------------------
// Lightbox
// ---------------------------------------------------------------------------

function openLightbox(index: number): void {
  refreshLightboxSet();
  if (!lightboxSet.length) return;
  lightboxIndex =
    ((index % lightboxSet.length) + lightboxSet.length) % lightboxSet.length;
  const { layout, caption } = lightboxSet[lightboxIndex];
  drawLayout($('lightbox-canvas') as HTMLCanvasElement, layout);
  $('lightbox-caption').textContent = caption;
  ($('lightbox') as HTMLElement).hidden = false;
  $('lightbox-close').focus();
}

function stepLightbox(delta: number): void {
  if (lightboxIndex < 0) return;
  openLightbox(lightboxIndex + delta);
}

function closeLightbox(): void {
  ($('lightbox') as HTMLElement).hidden = true;
  lightboxIndex = -1;
}

function currentLayout(): Layout | null {
  return lightboxIndex >= 0 ? (lightboxSet[lightboxIndex]?.layout ?? null) : null;
}

function currentComposition(): Composition | undefined {
  return lightboxIndex >= 0 ? lightboxSet[lightboxIndex]?.composition : undefined;
}

function exportName(extension: string): string {
  const layout = currentLayout();
  const base = layout?.seed
    ? `dialect-${fileSlug(String(layout.seed))}`
    : `dialect-${fileSlug(layout?.name ?? 'poster')}`;
  return `${base}.${extension}`;
}

// ---------------------------------------------------------------------------
// Upload: measure a poster image, then let extract() do the compiling.
// Colours are bucketed, the ground is read from the corners, the ink is the
// common colour that argues most with the ground, the accent is the most
// saturated colour that is neither, and the margin is where the ink starts.
// ---------------------------------------------------------------------------

interface Bucket {
  r: number;
  g: number;
  b: number;
  count: number;
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

async function measurePoster(file: File): Promise<SourcePoster> {
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Could not read ${file.name}`));
    image.src = imageUrl;
  });

  const W = 120;
  const H = 160;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  // Cover-crop into the 3:4 poster space the system thinks in.
  const scale = Math.max(W / image.naturalWidth, H / image.naturalHeight);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  ctx.drawImage(image, (W - dw) / 2, (H - dh) / 2, dw, dh);
  const { data } = ctx.getImageData(0, 0, W, H);

  const buckets = new Map<string, Bucket>();
  const pixel = (x: number, y: number): [number, number, number] => {
    const i = (y * W + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const [r, g, b] = pixel(x, y);
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0 };
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count += 1;
      buckets.set(key, bucket);
    }
  }
  const colours = [...buckets.values()]
    .map((bucket) => ({
      r: bucket.r / bucket.count,
      g: bucket.g / bucket.count,
      b: bucket.b / bucket.count,
      count: bucket.count,
    }))
    .sort((a, b) => b.count - a.count);

  // Ground: what the corners agree on, else the commonest colour.
  const corners = [pixel(2, 2), pixel(W - 3, 2), pixel(2, H - 3), pixel(W - 3, H - 3)];
  const ground = {
    r: corners.reduce((sum, c) => sum + c[0], 0) / 4,
    g: corners.reduce((sum, c) => sum + c[1], 0) / 4,
    b: corners.reduce((sum, c) => sum + c[2], 0) / 4,
  };
  const distance = (
    c: { r: number; g: number; b: number },
    o: { r: number; g: number; b: number },
  ) => Math.hypot(c.r - o.r, c.g - o.g, c.b - o.b);
  const background = toHex(ground.r, ground.g, ground.b);

  const inkCandidates = colours.filter((c) => distance(c, ground) > 90);
  const ink = inkCandidates[0] ?? colours[colours.length - 1] ?? { r: 20, g: 20, b: 20 };
  const foreground = toHex(ink.r, ink.g, ink.b);

  const accentCandidates = colours
    .filter((c) => distance(c, ground) > 70 && distance(c, ink) > 70)
    .sort(
      (a, b) =>
        saturation(b.r, b.g, b.b) * Math.sqrt(b.count) -
        saturation(a.r, a.g, a.b) * Math.sqrt(a.count),
    );
  const accentColour = accentCandidates[0];
  // A monochrome poster still needs a signal colour to generate with.
  const accent = accentColour
    ? toHex(accentColour.r, accentColour.g, accentColour.b)
    : '#d92323';

  // Margin + alignment: where the non-ground mass sits.
  let minX = W;
  let maxX = 0;
  let minY = H;
  let massX = 0;
  let mass = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const [r, g, b] = pixel(x, y);
      if (Math.hypot(r - ground.r, g - ground.g, b - ground.b) > 60) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        massX += x;
        mass += 1;
      }
    }
  }
  const insetRatio = mass ? Math.min(minX / W, (W - 1 - maxX) / W, minY / H) : 0.08;
  const margin = Math.round(Math.max(24, Math.min(96, insetRatio * 600)) / 8) * 8;
  const centroid = mass ? massX / mass / W : 0.5;
  const align = centroid < 0.44 ? 'left' : centroid > 0.56 ? 'right' : 'center';

  // The wall shows the measured colours; extraction reads the pixels
  // themselves plus a rough structural sketch (margin, alignment, a
  // title/body/accent/rule rhythm). Box detection is roadmap — until
  // then the sketch is labelled as what it is by being visibly rough.
  const blocks: MeasuredBox[] = [
    { kind: 'title', x: margin, y: margin, w: 600 - margin * 2, h: 160, size: 72, align },
    { kind: 'body', x: margin, y: 480, w: 360, h: 96, size: 16, align },
    { kind: 'accent', x: margin, y: 640, w: 64, h: 64 },
    { kind: 'rule', x: margin, y: 728, w: 600 - margin * 2, h: 3 },
  ];
  return {
    name: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') || 'Uploaded poster',
    imageUrl,
    width: 600,
    height: 800,
    background,
    foreground,
    accent,
    margin,
    align,
    blocks: blocks.map((block) => ({ ...block, text: '' })),
    corpus: {
      pixels: data,
      width: W,
      height: H,
      boxes: blocks,
      page: { width: 600, height: 800 },
    },
  };
}

async function handleUpload(files: FileList | File[]): Promise<void> {
  const images = [...files].filter((file) => file.type.startsWith('image/'));
  if (!images.length) {
    setStatus(
      'That was not an image — <strong>drop a poster</strong> (PNG or JPEG) and try again.',
    );
    return;
  }
  setStatus(
    `Measuring <strong>${images.length} poster${images.length === 1 ? '' : 's'}</strong>…`,
  );
  try {
    const measured: SourcePoster[] = [];
    for (const file of images.slice(0, 12)) measured.push(await measurePoster(file));
    sources = measured;
    usingSamples = false;
    compileAndRender(
      `Compiled <strong>${measured.length} uploaded poster${measured.length === 1 ? '' : 's'}</strong> — ` +
        'the wall, the tokens and the twelve below are speaking that language now.',
    );
    document
      .getElementById('tokens-heading')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    setStatus(
      `Could not measure that image. <strong>${escapeHtml((error as Error).message)}</strong>`,
    );
  }
}

// ---------------------------------------------------------------------------
// Seed walking + shuffle
// ---------------------------------------------------------------------------

const SEED_WORDS = [
  'grid',
  'signal',
  'margin',
  'poster',
  'field',
  'index',
  'room',
  'form',
  'zurich',
  'basel',
  'quiet',
  'night',
];

function setSeed(value: string): void {
  ($('seed') as HTMLInputElement).value = value;
  regenerate();
}

function stepSeed(delta: number): void {
  const input = $('seed') as HTMLInputElement;
  const current = input.value.trim() || 'dialect-01';
  const match = current.match(/^(.*?)(\d+)$/);
  if (match) {
    const next = Math.max(0, parseInt(match[2], 10) + delta);
    setSeed(`${match[1]}${String(next).padStart(match[2].length, '0')}`);
  } else {
    setSeed(`${current}-${delta > 0 ? '02' : '00'}`);
  }
}

function shuffleSeed(): void {
  const word = SEED_WORDS[Math.floor(Math.random() * SEED_WORDS.length)];
  setSeed(`${word}-${String(Math.floor(Math.random() * 900) + 100)}`);
}

let regenTimer: number | undefined;
function regenerateSoon(): void {
  window.clearTimeout(regenTimer);
  regenTimer = window.setTimeout(regenerate, 110);
}

function plainTextPaste(event: ClipboardEvent): void {
  event.preventDefault();
  const text = event.clipboardData?.getData('text/plain') ?? '';
  document.execCommand('insertText', false, text.replace(/\s*\n\s*/g, ' '));
}

function sampleSources(): SourcePoster[] {
  return SAMPLE_POSTERS.map(layoutFromSample);
}

function init(): void {
  sources = sampleSources();

  compileAndRender(
    `Compiled <strong>${sources.length} posters</strong> into a system. ` +
      'Drop your own above, or start typing in the specimen.',
  );

  // Editable specimen + seed: live, no submit button anywhere.
  for (const id of ['headline', 'body']) {
    const el = $(id);
    el.addEventListener('input', regenerateSoon);
    el.addEventListener('paste', plainTextPaste as EventListener);
    el.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key === 'Enter') {
        event.preventDefault();
        (event.target as HTMLElement).blur();
      }
    });
  }
  ($('seed') as HTMLInputElement).addEventListener('input', regenerateSoon);
  $('seed-prev').addEventListener('click', () => stepSeed(-1));
  $('seed-next').addEventListener('click', () => stepSeed(1));
  $('shuffle').addEventListener('click', shuffleSeed);

  // Upload: click, keyboard, drag-and-drop anywhere on the dropzone.
  const dropzone = $('dropzone');
  const upload = $('upload') as HTMLInputElement;
  dropzone.addEventListener('click', () => upload.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      upload.click();
    }
  });
  upload.addEventListener('change', () => {
    if (upload.files?.length) void handleUpload(upload.files);
    upload.value = '';
  });
  for (const type of ['dragenter', 'dragover']) {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('dragging');
    });
  }
  for (const type of ['dragleave', 'drop']) {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('dragging');
    });
  }
  dropzone.addEventListener('drop', (event) => {
    const files = (event as DragEvent).dataTransfer?.files;
    if (files?.length) void handleUpload(files);
  });
  // A stray drop elsewhere should not navigate the browser away.
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => event.preventDefault());

  $('restore-samples').addEventListener('click', () => {
    sources = sampleSources();
    usingSamples = true;
    compileAndRender(
      'Back to the <strong>sample set</strong> — six posters, one series.',
    );
  });

  // Token exports.
  $('copy-css').addEventListener('click', () => {
    if (system) void copyText(cssFor(), 'CSS variables');
  });
  $('download-css').addEventListener('click', () => {
    if (system) downloadText(cssFor(), 'dialect-tokens.css', 'text/css');
  });
  $('download-tokens').addEventListener('click', () => {
    if (tokens)
      downloadText(
        `${JSON.stringify(tokens, null, 2)}\n`,
        'dialect-tokens.json',
        'application/json',
      );
  });

  // Lightbox + poster exports.
  $('lightbox-close').addEventListener('click', closeLightbox);
  $('lightbox-prev').addEventListener('click', () => stepLightbox(-1));
  $('lightbox-next').addEventListener('click', () => stepLightbox(1));
  $('lightbox').addEventListener('click', (event) => {
    if (event.target === $('lightbox')) closeLightbox();
  });
  $('download-svg').addEventListener('click', () => {
    const layout = currentLayout();
    if (layout)
      downloadText(
        svgFor(layout, currentComposition()),
        exportName('svg'),
        'image/svg+xml',
      );
  });
  $('download-png').addEventListener('click', () => {
    const layout = currentLayout();
    if (!layout) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1500;
    canvas.height = 2000;
    drawLayout(canvas, layout);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, exportName('png'));
    }, 'image/png');
  });
  $('lightbox-css').addEventListener('click', () => {
    if (system) downloadText(cssFor(), 'dialect-tokens.css', 'text/css');
  });

  // Keyboard: arrows walk the seed (or the lightbox), S shuffles, Esc closes.
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target.isContentEditable;
    if (event.key === 'Escape') {
      closeLightbox();
      if (typing) target.blur();
      return;
    }
    if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
    const lightboxOpen = lightboxIndex >= 0;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (lightboxOpen) stepLightbox(1);
      else stepSeed(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (lightboxOpen) stepLightbox(-1);
      else stepSeed(-1);
    } else if (event.key.toLowerCase() === 's') {
      shuffleSeed();
    }
  });
}

init();
