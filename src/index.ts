// dialect — a compiler for visual identities.
//
// Feed it posters, photographs, type specimens, or editorial layouts and
// it extracts the design system underneath them as tokens; from those
// tokens it generates new compositions that are structurally related to
// the sources without copying any one of them. Cousins, not clones.
//
// This entry point is the public API. Extraction reads pixels for colour
// and texture and measured boxes for structure; generation turns tokens
// plus words into compositions, deterministically per seed; the exporters
// write tokens or a composition out as CSS variables, a Tailwind theme,
// Figma tokens, or SVG.

export type {
  Alignment,
  Composition,
  CompositionElement,
  DesignTokens,
  ElementKind,
  LayoutBox,
  RGB,
  TextAlign,
} from './core/types';

export {
  DEFAULT_TOKENS,
  defaultTokens,
  hexToRgb,
  isValidTokens,
  rgbToHex,
  tokenSummary,
  validateTokens,
} from './core/tokens';

export {
  extractTokensFromCorpus,
  extractTokensFromLayout,
  extractTokensFromPixels,
  mergeTokens,
} from './core/extract';
export type {
  CorpusSource,
  MeasuredBox,
  PageSize,
  PixelExtractionOptions,
} from './core/extract';

export { POSTER_HEIGHT, POSTER_WIDTH, generateCompositions } from './core/generator';
export type { CompositionContent, GenerateOptions } from './core/generator';

export {
  chance,
  createRng,
  hashSeed,
  intRange,
  mulberry32,
  pick,
  range,
  seededRandom,
  shuffle,
  weightedPick,
} from './core/rng';
export type { RandomFn, Rng, RngLike, Seed } from './core/rng';

export {
  SAMPLE_PALETTES,
  SAMPLE_POSTERS,
  renderSamplePixels,
  sampleContent,
  sampleLayouts,
  samplePalettes,
} from './core/samples';
export type {
  RenderedSample,
  SampleBlock,
  SamplePalette,
  SamplePoster,
} from './core/samples';

export {
  downloadBlob,
  downloadText,
  exportCSSVariables,
  exportFigmaTokens,
  exportSVG,
  exportTailwind,
  flattenTokens,
} from './exporters/index';
export type { TokenEntry } from './exporters/index';
export * as exporters from './exporters/index';
