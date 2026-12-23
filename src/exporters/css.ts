// CSS custom properties exporter.
//
// Accepts the DesignTokens shape produced by the compiler — named colour,
// spacing and type groups, a palette list, a type scale, or a mix — and
// flattens it into a single :root block. RGB colours become hex. Output ordering is deterministic:
// groups in a fixed order, names sorted within each group, so the same
// tokens always produce byte-identical CSS.

import { rgbToHex } from '../core/tokens';
import type { DesignTokens, RGB } from '../core/types';

type Leaf = string | number;

/** One flattened token. Shared by the other exporters so every format
 *  names the same token the same way. */
export interface TokenEntry {
  /** Normalised group, e.g. "color", "spacing", "fontSize". */
  group: string;
  /** Path below the group, e.g. ["pair", "1", "background"]. */
  path: string[];
  value: Leaf;
}

const GROUP_ORDER = [
  'color',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'spacing',
  'borderRadius',
  'borderWidth',
  'shadow',
  'opacity',
  'breakpoint',
  'duration',
  'easing',
];

/** Top-level keys that name a known group, under any of their spellings. */
const GROUP_ALIASES: Record<string, string> = {
  color: 'color',
  colors: 'color',
  palette: 'color',
  fontFamily: 'fontFamily',
  fontFamilies: 'fontFamily',
  fonts: 'fontFamily',
  fontSize: 'fontSize',
  fontSizes: 'fontSize',
  typeSizes: 'fontSize',
  fontWeight: 'fontWeight',
  fontWeights: 'fontWeight',
  lineHeight: 'lineHeight',
  lineHeights: 'lineHeight',
  letterSpacing: 'letterSpacing',
  letterSpacings: 'letterSpacing',
  spacing: 'spacing',
  space: 'spacing',
  spacingScale: 'spacing',
  borderRadius: 'borderRadius',
  radius: 'borderRadius',
  radii: 'borderRadius',
  borderWidth: 'borderWidth',
  borderWidths: 'borderWidth',
  shadow: 'shadow',
  shadows: 'shadow',
  boxShadow: 'shadow',
  opacity: 'opacity',
  opacities: 'opacity',
  breakpoint: 'breakpoint',
  breakpoints: 'breakpoint',
  screens: 'breakpoint',
  duration: 'duration',
  durations: 'duration',
  easing: 'easing',
  easings: 'easing',
};

/** Bare top-level keys that are colours in their own right. */
const SEMANTIC_COLORS = new Set([
  'background',
  'foreground',
  'ink',
  'accent',
  'primary',
  'secondary',
  'surface',
  'text',
  'muted',
  'border',
]);

/** Groups whose numeric values are lengths and gain a px unit. */
export const LENGTH_GROUPS = new Set([
  'fontSize',
  'letterSpacing',
  'spacing',
  'borderRadius',
  'borderWidth',
  'breakpoint',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An { r, g, b } colour, as the token contract spells it. */
function isRGB(value: unknown): value is RGB {
  return (
    isRecord(value) &&
    typeof value['r'] === 'number' &&
    typeof value['g'] === 'number' &&
    typeof value['b'] === 'number'
  );
}

function isLeaf(value: unknown): value is Leaf {
  return (
    (typeof value === 'string' && value.trim() !== '') ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/** Numeric-aware, locale-independent comparison so ordering never drifts. */
function compareNames(a: string, b: string): number {
  const chunksA = a.split(/(\d+)/);
  const chunksB = b.split(/(\d+)/);
  for (let i = 0; i < Math.max(chunksA.length, chunksB.length); i += 1) {
    const chunkA = chunksA[i] ?? '';
    const chunkB = chunksB[i] ?? '';
    if (chunkA === chunkB) continue;
    const numA = /^\d+$/.test(chunkA) ? Number(chunkA) : null;
    const numB = /^\d+$/.test(chunkB) ? Number(chunkB) : null;
    if (numA !== null && numB !== null) return numA - numB;
    return chunkA < chunkB ? -1 : 1;
  }
  return 0;
}

function comparePaths(a: string[], b: string[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const partA = a[i];
    const partB = b[i];
    if (partA === undefined) return -1;
    if (partB === undefined) return 1;
    const order = compareNames(partA, partB);
    if (order !== 0) return order;
  }
  return 0;
}

function kebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

/** Strip anything that could break out of a declaration. */
function cssValue(group: string, value: Leaf): string {
  if (typeof value === 'number') {
    const rounded = Math.round(value * 10000) / 10000;
    return LENGTH_GROUPS.has(group) ? `${rounded}px` : String(rounded);
  }
  return value
    .replace(/[;{}<>\n\r]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Flatten tokens into entries, in deterministic order. Known groups are
 * read first so their names win over the generic walk of whatever is left;
 * duplicates keep the first value seen.
 */
export function flattenTokens(tokens: DesignTokens): TokenEntry[] {
  const root = (tokens ?? {}) as unknown as Record<string, unknown>;
  const entries: TokenEntry[] = [];
  const seen = new Set<string>();
  const consumed = new Set<string>();

  const add = (group: string, path: string[], raw: unknown): void => {
    const value = isRGB(raw) ? rgbToHex(raw) : raw;
    if (!isLeaf(value)) return;
    const key = [group, ...path].join('/');
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ group, path, value });
  };

  const walk = (group: string, path: string[], value: unknown): void => {
    if (isLeaf(value) || isRGB(value)) {
      add(group, path, value);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => walk(group, [...path, String(index + 1)], item));
    } else if (isRecord(value)) {
      for (const key of Object.keys(value).sort(compareNames)) {
        walk(group, [...path, key], value[key]);
      }
    }
  };

  // Semantic colours sitting at the top level.
  for (const key of Object.keys(root).sort(compareNames)) {
    if (SEMANTIC_COLORS.has(key) && (isLeaf(root[key]) || isRGB(root[key]))) {
      add('color', [key], root[key]);
      consumed.add(key);
    }
  }

  // Named groups, under whichever spelling the tokens use.
  for (const key of Object.keys(root).sort(compareNames)) {
    const group = GROUP_ALIASES[key];
    if (!group) continue;
    consumed.add(key);
    const value = root[key];
    if (isLeaf(value)) {
      add(group, ['default'], value);
    } else if (Array.isArray(value)) {
      // A bare palette list reads as --color-1, --color-2, ...; other
      // scales keep their group name, e.g. --spacing-1.
      value.forEach((item, index) => walk(group, [String(index + 1)], item));
    } else {
      walk(group, [], value);
    }
  }

  // Compiler-specific shapes: a spacing unit, a type scale, poster type
  // roles, and colour pairs.
  if (isLeaf(root['spacingUnit'])) {
    add('spacing', ['unit'], root['spacingUnit']);
    consumed.add('spacingUnit');
  }
  if (Array.isArray(root['typeScale'])) {
    consumed.add('typeScale');
    root['typeScale'].forEach((size, index) =>
      add('fontSize', [String(index + 1)], size),
    );
  } else if (isRecord(root['typeScale'])) {
    consumed.add('typeScale');
    const scale = root['typeScale'];
    if (Array.isArray(scale['sizes'])) {
      scale['sizes'].forEach((size, index) => add('fontSize', [String(index + 1)], size));
    }
    add('fontSize', ['base'], scale['base']);
    add('typeScale', ['ratio'], scale['ratio']);
  }
  if (isRecord(root['type'])) {
    consumed.add('type');
    for (const [role, size] of Object.entries(root['type'])) {
      add('fontSize', [role], size);
    }
  }
  if (isRecord(root['typography'])) {
    consumed.add('typography');
    for (const [role, spec] of Object.entries(root['typography'])) {
      if (isLeaf(spec)) {
        add('fontSize', [role], spec);
      } else if (isRecord(spec)) {
        add('fontSize', [role], spec['size'] ?? spec['fontSize']);
        add('fontFamily', [role], spec['family'] ?? spec['fontFamily']);
        add('fontWeight', [role], spec['weight'] ?? spec['fontWeight']);
        add('lineHeight', [role], spec['lineHeight']);
        add('letterSpacing', [role], spec['letterSpacing']);
      }
    }
  }
  if (Array.isArray(root['pairs'])) {
    consumed.add('pairs');
    root['pairs'].forEach((pair, index) => {
      if (!isRecord(pair)) return;
      for (const key of Object.keys(pair).sort(compareNames)) {
        add('color', ['pair', String(index + 1), key], pair[key]);
      }
    });
  }

  // Anything else is still a token: keep it, under its own name.
  for (const key of Object.keys(root).sort(compareNames)) {
    if (consumed.has(key) || key === 'name' || key === 'id') continue;
    const value = root[key];
    if (isLeaf(value)) {
      const group = key === 'ruleWeight' ? 'borderWidth' : key;
      add(group, key === 'ruleWeight' ? ['rule'] : [], value);
    } else {
      walk(key, [], value);
    }
  }

  const groupRank = (group: string): number => {
    const rank = GROUP_ORDER.indexOf(group);
    return rank === -1 ? GROUP_ORDER.length : rank;
  };
  entries.sort(
    (a, b) =>
      groupRank(a.group) - groupRank(b.group) ||
      compareNames(a.group, b.group) ||
      comparePaths(a.path, b.path),
  );
  return entries;
}

/**
 * Export tokens as CSS custom properties in a :root block.
 *
 * Names are kebab-cased and prefixed by group: --color-accent,
 * --spacing-unit, --font-size-title. Numeric lengths gain px; weights,
 * ratios and opacities stay unitless.
 */
export function exportCSSVariables(tokens: DesignTokens): string {
  const lines = flattenTokens(tokens).map((entry) => {
    const name = [entry.group, ...entry.path].map(kebab).filter(Boolean).join('-');
    return `  --${name}: ${cssValue(entry.group, entry.value)};`;
  });
  return lines.length ? `:root {\n${lines.join('\n')}\n}\n` : ':root {\n}\n';
}
