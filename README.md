# Dialect

[![CI](https://github.com/xzabir/dialect/actions/workflows/ci.yml/badge.svg)](https://github.com/xzabir/dialect/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-141414.svg)](LICENSE)

A compiler for visual identities.

Not templates. A grammar. Feed Dialect a set of posters; it extracts the
decisions underneath them — palette and its pairings, spacing unit, margin,
type scale, alignment habit, rule weight — as plain, diffable tokens. From
those tokens it generates new compositions. Related. Not copies.

Cousins, not clones.

**Demo:** https://xzabir.github.io/dialect/ — six sample posters in, twelve
new compositions out. Change the seed. The family resemblance holds. Drop
your own posters on it and the system recompiles around them.

## Quickstart

TypeScript, no runtime dependencies. Not on npm yet — clone it, build it,
import the result:

```sh
npm install
npm run build   # library -> dist/index.js, with types
npm run dev     # the demo, locally
```

```ts
import {
  SAMPLE_POSTERS,
  exportCSSVariables,
  extractTokensFromCorpus,
  generateCompositions,
  renderSamplePixels,
} from './src/index';

// 1. Extract. The sample corpus: six posters, pixels for colour,
//    measured boxes for structure.
const tokens = extractTokensFromCorpus(
  SAMPLE_POSTERS.map((poster) => {
    const rendered = renderSamplePixels(poster);
    return {
      pixels: rendered.pixels,
      width: rendered.width,
      height: rendered.height,
      boxes: poster.blocks,
      page: { width: poster.width, height: poster.height },
    };
  }),
);

// 2. Generate. Same tokens, same seed, same twelve compositions. Always.
const compositions = generateCompositions(
  tokens,
  {
    headline: 'Form & Field',
    body: 'Works on paper, steel and projected light. Twelve artists, one room.',
  },
  { seed: 'zurich-1962', count: 12 },
);

// 3. Export. Tokens become CSS custom properties.
const css = exportCSSVariables(tokens);
```

```css
:root {
  --color-1: #f2efe9;
  --color-2: #141414;
  --color-3: #e7e1d5;
  --color-4: #d92323;
  --color-accent: #d92323;
  --color-background: #f2efe9;
  --color-ink: #141414;
  --color-pair-1-background: #f2efe9;
  --color-pair-1-foreground: #141414;
  --color-pair-1-accent: #d92323;
  --font-size-1: 10px;
  --font-size-2: 16px;
  /* …every token, in a fixed order. Same tokens, byte-identical CSS. */
}
```

Your own corpus is the same call with your measurements attached. Each
source carries what it can — pixels, boxes, or both:

```ts
const tokens = extractTokensFromCorpus([
  {
    // RGBA pixels, ImageData order (from a canvas, say)
    pixels,
    width,
    height,
    // Measured blocks in the poster's own coordinate space
    boxes: [
      { kind: 'title', x: 48, y: 112, w: 504, h: 190, text: 'FORM & FIELD', size: 84 },
      { kind: 'body', x: 48, y: 560, w: 312, h: 96, text: 'Works on paper.', size: 16 },
    ],
    page: { width: 600, height: 800 },
  },
  // Three to ten pieces from one identity. One poster is an anecdote.
]);
```

Pixels alone compile colour and texture; boxes alone compile structure
with neutral colour defaults. Both together compile a system.

## What is extracted

Behaviour, not ingredients.

- **Colour roles.** Not a palette alone — the background / foreground /
  accent pairings the corpus actually used, inversions included. A palette
  says red exists. Pairings say red is never the ground. Except once.
- **Spacing.** The unit every margin and gap is a multiple of.
- **Margin.** A ratio of page width. Survives a change of size.
- **Type scale.** Six steps, measured role to role. Hierarchy as arithmetic.
- **Alignment.** A habit with weights behind it. Mostly left, centred for
  the quiet one.
- **Rhythm.** Columns, rule weight, blocks per poster, block kinds.
- **Texture.** Grain, from the pixels: flat work near zero, photocopied
  work toward one.

Full token reference: [docs/tokens.md](docs/tokens.md).
Generation, archetypes, seeds: [docs/generation.md](docs/generation.md).
Worked example: [examples/swiss-posters.md](examples/swiss-posters.md).
Runnable sketch: [examples/basic.ts](examples/basic.ts).

## API

Everything public is exported from `src/index.ts` (built to
`dist/index.js`). The shape that passes between stages is `DesignTokens` —
plain JSON-able data, defined in `src/core/types.ts`.

### Extraction

```ts
extractTokensFromCorpus(sources); // pieces -> DesignTokens
extractTokensFromPixels(pixels, w, h); // colour, roles, texture
extractTokensFromLayout(boxes, page); // structure -> Partial<DesignTokens>
mergeTokens(base, ...overrides); // later sets win, field by field
```

Pure. Same input, same tokens; input is not mutated. Corpus extraction
pools colour across the set and combines structure by median, so one
eccentric poster cannot drag the margin with it. The returned tokens
carry measured detail alongside the contract fields — `pairs`,
`alignmentWeights`, `blockKinds`, `blocksPerPoster`, `ruleWeight`,
`gutter`, `typeScaleDetail`, `sourceCount` — which generation and the
exporters read, and `validateTokens` ignores by design.

### Generation

```ts
generateCompositions(tokens, content?, options?)
```

`content` is `{ headline, body, caption, meta }` (or a headline string).
Options: `seed` (default `'dialect'`, string or number), `count`
(default `12`), `width`/`height` (default `POSTER_WIDTH` × `POSTER_HEIGHT`,
600 × 800). Returns `Composition[]`: `seed`, `width`, `height`,
`background`, and `elements` — `headline`, `body`, `image`, `rule` —
each with `x, y, w, h`, a `color`, and where relevant `text`, `fontSize`,
`align`. Every element sits inside the page, on the extracted grid,
clear of the others.

Deterministic. A seed can go in a commit message or a filename
(`poster-zurich-1962.svg`) and anyone reproduces the exact composition.
Randomness you cannot replay is weather.

### Exporters

```ts
exportCSSVariables(tokens); // :root block of custom properties
exportTailwind(tokens); // Tailwind theme object, as source text
exportFigmaTokens(tokens); // Figma variables JSON ($type/$value)
exportSVG(composition); // standalone SVG document
downloadText(name, text); // browser download helpers
downloadBlob(name, blob);
```

Ordering is fixed and names are sorted within groups, so the same tokens
always produce byte-identical output. Diffs stay readable. The same
functions are also grouped under the `exporters` namespace.

### The rest

`SAMPLE_POSTERS`, `sampleLayouts`, `samplePalettes`, `sampleContent`,
`renderSamplePixels` — the built-in corpus and its rasteriser.
`defaultTokens`, `validateTokens`, `isValidTokens`, `tokenSummary`,
`rgbToHex`, `hexToRgb` — token housekeeping. `createRng`, `seededRandom`,
`hashSeed` — the PRNG generation runs on (mulberry32), exported because a
hidden random source cannot be debugged, cited, or trusted.

## Limits. Stated plainly.

- **Pixels give colour and texture. They do not give layout.** Extraction
  from an image measures what colours recur and how the surface behaves.
  It cannot yet tell a title block from a photograph, or a margin from
  empty paper. Layout still needs boxes — measured by hand, or supplied
  by your own tooling. Box detection and OCR are later work, and they are
  the hard part. Until then, the hand-measured path is not a workaround.
  It is the correction layer.
- **Generation is structural.** Elements with roles and colours, placed
  by constraint on the extracted grid. The SVG exporter sets real text,
  but there is no image placement and no opinion about your typeface.
  What goes in the boxes is your job, as it should be.
- **The grammar is shallow.** Alignment weights, block rhythm, hierarchy,
  pairings, six structural archetypes. It does not yet know a diagonal is
  a motif rather than an accident, or that the one poster breaking every
  rule is the point.
- **Colour is sRGB in, hex out.** No perceptual space, no print gamut, no
  opinion about your red on uncoated stock. Yet.
- **Medians hide intent.** The centre of a corpus is described well.
  Identities often live at the edges.

What works: extraction is deterministic, pairings reflect the corpus,
generation replays by seed, compositions respect the page and the grid.
The tests pin those claims. No more. Claiming more would be marketing.

## Roadmap

1. **Boxes and OCR.** Detect layout regions and read type from images, so
   ingestion covers composition and hierarchy — not only colour and
   texture. Hand correction stays.
2. **Richer grammar.** Motifs, diagonals, image-to-type ratios, prohibitions.
   The interesting part of an identity is usually what it refuses.
3. **Token export, wider.** Style Dictionary, print swatches.
4. **Corpus tooling.** Diff two systems. Merge two identities and watch
   where they fight. Track drift across years of work.

## Develop

```sh
npm install
npm run typecheck
npm test
npm run lint
npm run build        # library -> dist/
npm run build:demo   # demo -> dist-demo/ (what Pages deploys)
npm run dev          # demo with hot reload
```

Node 20+. Dev dependencies only; the library itself has none.
See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).

## Licence

MIT. See [LICENSE](LICENSE). Take the grammar. Argue with it. Make it yours.
