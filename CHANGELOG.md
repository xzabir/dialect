# Changelog

All notable changes to Dialect. Dates are release dates; versions follow
[Semantic Versioning](https://semver.org). Before 1.0, minor versions may
break the token shape — the shape is the experiment.

## Unreleased

- Rebuilt in TypeScript: a typed core (`src/core`), exporters
  (`src/exporters`), and an editorial playground, built with Vite.
  The public API is `src/index.ts`; `npm run build` emits
  `dist/index.js` with declarations, `npm run build:demo` emits the
  demo GitHub Pages deploys.
- `extractTokensFromCorpus(sources)` — compile a set of pieces (pixels,
  measured boxes, or both per piece) into one token set: colour pooled
  by area, structure combined by median, colour pairings kept per piece
  including inversions.
- `extractTokensFromPixels` / `extractTokensFromLayout` /
  `mergeTokens` — the two halves of extraction, separately callable.
- `generateCompositions(tokens, content, { seed, count })` —
  constraint-based placement on the extracted grid across six
  archetypes; deterministic per seed, count is a prefix.
- Exporters: `exportCSSVariables`, `exportTailwind`,
  `exportFigmaTokens`, `exportSVG`, plus browser download helpers.
  Same tokens, byte-identical output.
- CI (typecheck, lint, format, tests, both builds on Node 22) and
  GitHub Pages deploying the built demo.

## 0.1.0 — 2026-12-23

First sketch of the compiler. Not the compiler.

- `extractSystem(posters?)` — palette weighted by use, background /
  foreground / accent pairings preserved including inversions, spacing
  unit, margin as a ratio of width, type scale measured role to role,
  alignment as weights, columns, rule weight, block rhythm.
- `generateLayouts(system, { count, seed, headline, body })` — seeded,
  deterministic layouts in a 600 × 800 space.
- `exportCSSVariables(system)` — tokens as a deterministic `:root`
  block of CSS custom properties.
- `seededRandom(seed)`, `SAMPLE_POSTERS`, `POSTER_WIDTH`,
  `POSTER_HEIGHT`, a browser demo, and tests under Node's built-in
  runner. No dependencies, no build step.

Known limits at 0.1.0: input is measured by hand; image ingestion, where
present, extracts colour and texture only — layout needs boxes, and OCR is
not in. Generation is structural. See the README, "Limits".
