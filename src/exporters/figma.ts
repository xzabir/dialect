// Figma / W3C design-token exporter.
//
// Emits DTCG-format JSON ($type / $value leaves) that Figma token plugins
// and Style Dictionary both read. Dimensions carry an explicit unit,
// font families become stacks, and ordering follows flattenTokens, so the
// same tokens always produce byte-identical JSON.

import type { DesignTokens } from '../core/types';
import { LENGTH_GROUPS, flattenTokens } from './css';
import type { TokenEntry } from './css';

/** Token group -> DTCG $type. Unlisted groups are inferred from the value. */
const TOKEN_TYPES: Record<string, string> = {
  color: 'color',
  fontFamily: 'fontFamily',
  fontWeight: 'fontWeight',
  lineHeight: 'number',
  opacity: 'number',
  shadow: 'shadow',
  duration: 'duration',
};

type TokenNode = { [key: string]: unknown };

const DIMENSION = /^(-?\d+(?:\.\d+)?)(px|rem|em|%)$/;
const COLOR = /^(#(?:[0-9a-f]{3,8})|rgba?\(|hsla?\()/i;

function dimensionValue(value: string | number): unknown {
  if (typeof value === 'number') {
    return { value: Math.round(value * 10000) / 10000, unit: 'px' };
  }
  const match = DIMENSION.exec(value.trim());
  if (match) return { value: Number(match[1]), unit: match[2] };
  return value;
}

function durationValue(value: string | number): unknown {
  if (typeof value === 'number') return { value, unit: 'ms' };
  const match = /^(-?\d+(?:\.\d+)?)(ms|s)$/.exec(value.trim());
  if (match) return { value: Number(match[1]), unit: match[2] };
  return value;
}

function tokenLeaf(entry: TokenEntry): TokenNode {
  const { group, value } = entry;
  let type = TOKEN_TYPES[group];
  if (!type && LENGTH_GROUPS.has(group)) type = 'dimension';
  if (!type) {
    if (typeof value === 'number') type = 'number';
    else if (COLOR.test(value)) type = 'color';
    else if (DIMENSION.test(value.trim())) type = 'dimension';
  }

  let tokenValue: unknown = value;
  if (type === 'dimension') tokenValue = dimensionValue(value);
  else if (type === 'duration') tokenValue = durationValue(value);
  else if (type === 'fontFamily' && typeof value === 'string') {
    tokenValue = value
      .split(',')
      .map((family) => family.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
  } else if (typeof value === 'number') {
    tokenValue = Math.round(value * 10000) / 10000;
  }

  // $type first, $value second — the order token tools display.
  return type ? { $type: type, $value: tokenValue } : { $value: tokenValue };
}

function setPath(root: TokenNode, path: string[], leaf: TokenNode): void {
  let node = root;
  for (const key of path.slice(0, -1)) {
    if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
    node = node[key] as TokenNode;
  }
  const last = path[path.length - 1] ?? 'default';
  const existing = node[last];
  if (typeof existing === 'object' && existing !== null && !('$value' in existing)) {
    // A leaf landing where a group already sits becomes its default token.
    (existing as TokenNode)['default'] = leaf;
  } else if (existing === undefined) {
    node[last] = leaf;
  }
}

/**
 * Export tokens as W3C design-token JSON, ready for Figma.
 *
 * Groups keep their token names (color, spacing, fontSize, ...); nested
 * paths become nested groups, e.g. color.pair.1.background.
 */
export function exportFigmaTokens(tokens: DesignTokens): string {
  const root: TokenNode = {};
  for (const entry of flattenTokens(tokens)) {
    if (typeof root[entry.group] !== 'object' || root[entry.group] === null) {
      root[entry.group] = {};
    }
    const path = entry.path.length ? entry.path : ['default'];
    setPath(root[entry.group] as TokenNode, path, tokenLeaf(entry));
  }
  return `${JSON.stringify(root, null, 2)}\n`;
}
