// The shared vocabulary of dialect.
//
// Extraction reads posters and layouts and produces DesignTokens. Generation
// reads DesignTokens and produces a Composition. Exporters read either one
// and write CSS, Tailwind, Figma tokens, or SVG. Everything passes through
// the shapes in this file, so they stay plain data: no classes, no DOM, no
// behaviour. If it cannot survive JSON.stringify, it does not belong here.

/** A colour as 8-bit sRGB channels. Each channel is an integer, 0–255. */
export interface RGB {
  r: number;
  g: number;
  b: number;
}

/**
 * The alignment habit of an identity, not of a single block.
 * `mixed` means the corpus genuinely uses more than one alignment and
 * generation is free to choose per composition.
 */
export type Alignment = 'left' | 'center' | 'mixed';

/** How text sits inside its own box. Unlike Alignment, never `mixed`. */
export type TextAlign = 'left' | 'center' | 'right';

/** The kinds of block a composition is built from. */
export type ElementKind = 'headline' | 'body' | 'image' | 'rule';

/**
 * A programmable design system, distilled from a set of source pieces.
 * Every number is a claim about the source work that can be inspected,
 * overridden, or argued with — hand-editing tokens is a supported workflow.
 */
export interface DesignTokens {
  /** Colours the identity uses, ordered by prominence, most-used first. */
  palette: RGB[];
  /** The ground. Usually palette[0], but kept explicit so inversions work. */
  background: RGB;
  /** The main foreground: body text, rules, the quiet majority. */
  ink: RGB;
  /** The colour allowed to argue. Used sparingly or it stops being one. */
  accent: RGB;
  /** Base spacing step in px. Gaps and offsets are multiples of this. */
  spacingUnit: number;
  /** Type sizes in px, strictly ascending, smallest voice first. */
  typeScale: number[];
  /** Dominant alignment habit across the corpus. */
  alignment: Alignment;
  /** Column count of the underlying grid. Integer, 1–24. */
  gridColumns: number;
  /** Surface quality: 0 is flat and clean, 1 is heavy grain. */
  texture: number;
  /** Margin as a fraction of page width, 0 (full bleed) to under 0.5. */
  marginRatio: number;
}

/**
 * A measured block in a source layout: where it sits and what it is.
 * Coordinates are in the source piece's own px space, origin top-left.
 */
export interface LayoutBox {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ElementKind;
}

/** One placed element of a generated composition. */
export interface CompositionElement {
  kind: ElementKind;
  /** Position and size in the composition's px space, origin top-left. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Copy for headline/body elements. Absent for image and rule. */
  text?: string;
  /** Fill colour for image/rule, text colour for headline/body. */
  color: RGB;
  /** Type size in px for headline/body, drawn from the token type scale. */
  fontSize?: number;
  /** Text alignment inside the box. Defaults to the token alignment. */
  align?: TextAlign;
}

/**
 * A generated composition: one poster the identity permits.
 * Deterministic — the same tokens and the same seed produce this exact
 * arrangement, so a composition can be referenced, diffed, and re-rendered.
 */
export interface Composition {
  seed: number;
  width: number;
  height: number;
  background: RGB;
  elements: CompositionElement[];
}
