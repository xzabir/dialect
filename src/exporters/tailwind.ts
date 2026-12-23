// Tailwind theme exporter.
//
// Emits a plain JS/TS module whose default export drops straight into a
// Tailwind config: tokens land under theme.extend, so they sit alongside
// the defaults instead of replacing them. Ordering follows flattenTokens,
// so the same tokens always produce byte-identical output.

import type { DesignTokens } from '../core/types';
import { LENGTH_GROUPS, flattenTokens } from './css';
import type { TokenEntry } from './css';

/** Token group -> theme.extend key. Unlisted groups keep their own name. */
const THEME_KEYS: Record<string, string> = {
  color: 'colors',
  fontFamily: 'fontFamily',
  fontSize: 'fontSize',
  fontWeight: 'fontWeight',
  lineHeight: 'lineHeight',
  letterSpacing: 'letterSpacing',
  spacing: 'spacing',
  borderRadius: 'borderRadius',
  borderWidth: 'borderWidth',
  shadow: 'boxShadow',
  opacity: 'opacity',
  breakpoint: 'screens',
  duration: 'transitionDuration',
  easing: 'transitionTimingFunction',
};

type ThemeValue = string | number | string[] | [string, { lineHeight: string | number }];
type ThemeNode = { [key: string]: ThemeValue | ThemeNode };

function themeValue(entry: TokenEntry): ThemeValue {
  const { group, value } = entry;
  if (group === 'fontFamily' && typeof value === 'string') {
    // Tailwind wants a stack, not a comma-joined string.
    return value
      .split(',')
      .map((family) => family.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
  }
  if (typeof value === 'number') {
    const rounded = Math.round(value * 10000) / 10000;
    if (LENGTH_GROUPS.has(group)) return `${rounded}px`;
    if (group === 'duration') return `${rounded}ms`;
    return rounded;
  }
  return value;
}

function setPath(root: ThemeNode, path: string[], value: ThemeValue): void {
  let node = root;
  for (const key of path.slice(0, -1)) {
    const next = node[key];
    if (typeof next !== 'object' || Array.isArray(next)) node[key] = {};
    node = node[key] as ThemeNode;
  }
  const last = path[path.length - 1] ?? 'default';
  // A leaf landing where a group already sits becomes its DEFAULT, which
  // is how Tailwind spells "the bare utility".
  if (typeof node[last] === 'object' && !Array.isArray(node[last])) {
    (node[last] as ThemeNode)['DEFAULT'] = value;
  } else if (node[last] === undefined) {
    node[last] = value;
  }
}

/** Serialise with sorted-by-construction keys and JSON-quoted strings. */
function serialise(value: ThemeValue | ThemeNode, indent: string): string {
  if (Array.isArray(value)) {
    if (value.length === 2 && typeof value[1] === 'object') {
      const [size, options] = value as [string, { lineHeight: string | number }];
      return `[${JSON.stringify(size)}, { lineHeight: ${JSON.stringify(options.lineHeight)} }]`;
    }
    return `[${(value as string[]).map((item) => JSON.stringify(item)).join(', ')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    if (!keys.length) return '{}';
    const inner = `${indent}  `;
    const lines = keys.map((key) => {
      const label = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
      return `${inner}${label}: ${serialise(value[key] as ThemeValue | ThemeNode, inner)},`;
    });
    return `{\n${lines.join('\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/**
 * Export tokens as a Tailwind config module.
 *
 * Font sizes pick up a matching line-height as Tailwind's
 * [size, { lineHeight }] tuple; font families become stacks; numeric
 * lengths gain px and durations gain ms.
 */
export function exportTailwind(tokens: DesignTokens): string {
  const entries = flattenTokens(tokens);

  // Line heights that share a name with a font size fold into its tuple
  // instead of appearing twice.
  const lineHeights = new Map<string, string | number>();
  const fontSizeNames = new Set(
    entries
      .filter((entry) => entry.group === 'fontSize')
      .map((entry) => entry.path.join('/')),
  );
  for (const entry of entries) {
    if (entry.group === 'lineHeight' && fontSizeNames.has(entry.path.join('/'))) {
      lineHeights.set(entry.path.join('/'), themeValue(entry) as string | number);
    }
  }

  const extend: ThemeNode = {};
  for (const entry of entries) {
    if (entry.group === 'lineHeight' && lineHeights.has(entry.path.join('/'))) continue;
    const themeKey = THEME_KEYS[entry.group] ?? entry.group;
    if (typeof extend[themeKey] !== 'object') extend[themeKey] = {};
    const groupNode = extend[themeKey] as ThemeNode;
    const path = entry.path.length ? entry.path : ['default'];

    let value = themeValue(entry);
    if (entry.group === 'fontSize') {
      const lineHeight = lineHeights.get(entry.path.join('/'));
      if (lineHeight !== undefined) value = [String(value), { lineHeight }];
    }
    setPath(groupNode, path, value);
  }

  const config = { theme: { extend } };
  return `export default ${serialise(config, '')};\n`;
}
