// Design tokens: the defaults, what counts as valid, and how to say a
// token set in one line. Extraction produces tokens, generation and the
// exporters consume them; this file is the contract they meet at.

import type { Alignment, DesignTokens, RGB } from './types';

const ALIGNMENTS: readonly Alignment[] = ['left', 'center', 'mixed'];

/**
 * The house identity, used when no corpus has been compiled yet:
 * warm paper, near-black ink, signal red, a six-column grid, left-aligned.
 * Frozen — call defaultTokens() for a copy you may mutate.
 */
export const DEFAULT_TOKENS: DesignTokens = deepFreeze({
  palette: [
    { r: 242, g: 239, b: 233 }, // #f2efe9 paper
    { r: 20, g: 20, b: 20 }, // #141414 ink
    { r: 217, g: 35, b: 35 }, // #d92323 signal red
    { r: 231, g: 225, b: 213 }, // #e7e1d5 stone
  ],
  background: { r: 242, g: 239, b: 233 },
  ink: { r: 20, g: 20, b: 20 },
  accent: { r: 217, g: 35, b: 35 },
  spacingUnit: 8,
  typeScale: [11, 16, 24, 32, 56, 84],
  alignment: 'left',
  gridColumns: 6,
  texture: 0.15,
  marginRatio: 0.08,
});

/** A fresh, mutable copy of the default tokens. Safe to edit in place. */
export function defaultTokens(): DesignTokens {
  return {
    palette: DEFAULT_TOKENS.palette.map(cloneRGB),
    background: cloneRGB(DEFAULT_TOKENS.background),
    ink: cloneRGB(DEFAULT_TOKENS.ink),
    accent: cloneRGB(DEFAULT_TOKENS.accent),
    spacingUnit: DEFAULT_TOKENS.spacingUnit,
    typeScale: [...DEFAULT_TOKENS.typeScale],
    alignment: DEFAULT_TOKENS.alignment,
    gridColumns: DEFAULT_TOKENS.gridColumns,
    texture: DEFAULT_TOKENS.texture,
    marginRatio: DEFAULT_TOKENS.marginRatio,
  };
}

/**
 * Check a value against the token contract. Accepts `unknown` because the
 * interesting callers are holding parsed JSON, not typed objects.
 *
 * Returns a list of problems in plain language; an empty list means valid.
 * Unknown extra fields are ignored, so token files can grow new fields
 * without breaking older readers.
 */
export function validateTokens(tokens: unknown): string[] {
  if (!isRecord(tokens)) {
    return ['tokens must be an object'];
  }

  const errors: string[] = [];

  if (!Array.isArray(tokens.palette) || tokens.palette.length === 0) {
    errors.push('palette must contain at least one colour');
  } else {
    tokens.palette.forEach((colour, i) => {
      errors.push(...validateRGB(colour, `palette[${i}]`));
    });
  }

  errors.push(...validateRGB(tokens.background, 'background'));
  errors.push(...validateRGB(tokens.ink, 'ink'));
  errors.push(...validateRGB(tokens.accent, 'accent'));

  if (!isPositiveNumber(tokens.spacingUnit)) {
    errors.push('spacingUnit must be a positive number of px');
  }

  if (!Array.isArray(tokens.typeScale) || tokens.typeScale.length === 0) {
    errors.push('typeScale must contain at least one size');
  } else if (!tokens.typeScale.every(isPositiveNumber)) {
    errors.push('typeScale sizes must be positive numbers of px');
  } else if (!isStrictlyIncreasing(tokens.typeScale)) {
    errors.push('typeScale must be strictly increasing, smallest first');
  }

  if (!ALIGNMENTS.includes(tokens.alignment as Alignment)) {
    errors.push('alignment must be "left", "center", or "mixed"');
  }

  if (
    !Number.isInteger(tokens.gridColumns) ||
    (tokens.gridColumns as number) < 1 ||
    (tokens.gridColumns as number) > 24
  ) {
    errors.push('gridColumns must be an integer between 1 and 24');
  }

  if (!isNumberInRange(tokens.texture, 0, 1)) {
    errors.push('texture must be between 0 (flat) and 1 (heavy grain)');
  }

  if (
    typeof tokens.marginRatio !== 'number' ||
    !Number.isFinite(tokens.marginRatio) ||
    tokens.marginRatio < 0 ||
    tokens.marginRatio >= 0.5
  ) {
    errors.push('marginRatio must be at least 0 and less than 0.5');
  }

  return errors;
}

/** Type guard form of validateTokens, for narrowing parsed JSON. */
export function isValidTokens(tokens: unknown): tokens is DesignTokens {
  return validateTokens(tokens).length === 0;
}

/**
 * One line that says what kind of identity this is, for logs, lists, and
 * the space under a generated poster. Assumes valid tokens but will not
 * throw on an empty palette or type scale.
 */
export function tokenSummary(tokens: DesignTokens): string {
  const parts: string[] = [];

  if (tokens.palette.length > 0) {
    const hexes = tokens.palette.map(rgbToHex).join(' ');
    parts.push(`${tokens.palette.length} colours (${hexes})`);
  }
  parts.push(
    `background ${rgbToHex(tokens.background)}, ` +
      `ink ${rgbToHex(tokens.ink)}, accent ${rgbToHex(tokens.accent)}`,
  );
  parts.push(`${tokens.gridColumns} columns, ${tokens.alignment} aligned`);
  parts.push(`spacing ${tokens.spacingUnit}px`);
  if (tokens.typeScale.length > 0) {
    const smallest = tokens.typeScale[0];
    const largest = tokens.typeScale[tokens.typeScale.length - 1];
    parts.push(
      smallest === largest ? `type ${smallest}px` : `type ${smallest}–${largest}px`,
    );
  }
  parts.push(`margin ${formatPercent(tokens.marginRatio)}`);
  parts.push(`texture ${tokens.texture}`);

  return parts.join(' · ');
}

/** '#f2efe9' style hex. Channels are clamped and rounded. */
export function rgbToHex(colour: RGB): string {
  const channel = (value: number): string =>
    Math.min(255, Math.max(0, Math.round(value)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(colour.r)}${channel(colour.g)}${channel(colour.b)}`;
}

/** Parse '#rgb' or '#rrggbb' (the '#' is optional). Null if it is neither. */
export function hexToRgb(hex: string): RGB | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) {
    return null;
  }
  const digits = match[1] as string;
  const expanded =
    digits.length === 3
      ? digits
          .split('')
          .map((d) => d + d)
          .join('')
      : digits;
  return {
    r: parseInt(expanded.slice(0, 2), 16),
    g: parseInt(expanded.slice(2, 4), 16),
    b: parseInt(expanded.slice(4, 6), 16),
  };
}

function cloneRGB(colour: RGB): RGB {
  return { r: colour.r, g: colour.g, b: colour.b };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
    Object.freeze(value);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateRGB(value: unknown, name: string): string[] {
  if (!isRecord(value)) {
    return [`${name} must be an { r, g, b } colour`];
  }
  const errors: string[] = [];
  for (const channel of ['r', 'g', 'b'] as const) {
    const v = value[channel];
    if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 255) {
      errors.push(`${name}.${channel} must be an integer between 0 and 255`);
    }
  }
  return errors;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNumberInRange(value: unknown, min: number, max: number): boolean {
  return (
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
  );
}

function isStrictlyIncreasing(values: number[]): boolean {
  return values.every((value, i) => i === 0 || value > (values[i - 1] as number));
}

function formatPercent(ratio: number): string {
  const percent = Math.round(ratio * 1000) / 10;
  return `${Number.isInteger(percent) ? percent.toFixed(0) : percent}%`;
}
