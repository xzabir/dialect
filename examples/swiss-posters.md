# Example: a Swiss poster series, compiled

Six posters. One imaginary exhibition. Paper white, ink black, signal red.
Left-aligned, mostly. Generous margins, one loud element per sheet, red
kept on a short leash.

The question: is there a system under them, and can it make a seventh
poster that belongs?

## The corpus

The built-in sample set (`SAMPLE_POSTERS`): _Form & Field_, _Night
Programme_, _Signal_, _The Quiet Room_, _Index 04_, _Closing Week_. Each
carries measured blocks — colours by role, margin, spacing, columns,
alignment, type sizes — and can be rasterised with `renderSamplePixels`
so pixel extraction has something real to chew on. That measurement step
is the current price of admission: pixels give colour and texture, but
layout still needs boxes, and reading the type needs OCR. Both are
roadmap. See "Where this example cheats", below.

## Extract

```ts
import {
  SAMPLE_POSTERS,
  extractTokensFromCorpus,
  generateCompositions,
  exportCSSVariables,
  renderSamplePixels,
} from '../src/index';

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
```

Read the result as claims, because that is what they are:

- **Palette by area:** `#f2efe9` paper, `#141414` ink, `#e7e1d5` the
  quiet room's ground, `#d92323` signal red — and a fifth, `#dc3b3b`,
  where red text bars over paper average out. Extraction reports what
  the pixels say, including the artefact.
- **Red is an accent — except once.** The pairings keep `#d92323` in the
  accent role three times, flood the ground with it once (_Signal_), and
  once keep it out entirely (_The Quiet Room_). A palette alone would
  lose that. Pairings keep the inversion as a possibility with the right
  frequency: occasional, not equal.
- **The margin is 8% of width.** 48 px on a 600 px sheet. Confident, not
  timid. As a ratio it survives A2, a phone screen, a favicon, in that
  order of plausibility.
- **Type steps by ~1.56.** Caption 10, body 16, then 25, 39, 61, 95.
  Steep. This identity does not do middle sizes; it whispers or it shouts.
- **Left, with exceptions.** Alignment weights come out left 0.625,
  centre 0.167, right 0.208 — the centred poster and the right-aligned
  closer recorded as weights, not erased by the mode.
- **Five blocks a poster, on an 8 px unit, six columns.** Density is
  part of the voice. A generated composition with eleven elements would
  be fluent and wrong.

Disagree with a claim? Edit the token. `tokens.marginRatio = 0.11` is a
valid critical act.

## Generate

```ts
const compositions = generateCompositions(
  tokens,
  {
    headline: 'Form & Field',
    body: 'Works on paper, steel and projected light. Twelve artists, one room.',
  },
  { seed: 'zurich-1962', count: 12 },
);
```

Twelve structural compositions in 600 × 800: headline, body, image and
rule elements inside the page, on the extracted grid, dressed in the
extracted pairings, margin, alignment habit and type scale. Seed
`'zurich-1962'` always yields the same twelve — cite it, reproduce it,
argue about composition `:7` by name. `'basel-1957'` makes different
choices from the same grammar.

Judge family resemblance, not finish. None of these is a poster yet. The
test is whether left-aligned mass, quiet ground and one loud element
survive the shuffle. A variant that belongs to some other identity means a
rule is missing from the tokens. Finding that rule is worth more than the
variant.

## Export

```ts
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
  --spacing-unit: 8px;
  --margin-ratio: 0.08;
  /* …every token, in a fixed order. Same tokens, byte-identical CSS. */
}
```

The identity now lives where the next poster, page or programme will
actually be made. That is the point of compiling it. `exportTailwind`
and `exportFigmaTokens` write the same tokens for their respective
tools; `exportSVG` writes one composition as a standalone document.

## Where this example cheats

- **The corpus is tidy.** Six axis-aligned, flat-colour pieces, measured by
  hand. Real identities include photography, diagonals, overprinting, and
  one famous poster that breaks every rule the others follow. Dialect
  pools colour and takes medians of structure; it does not yet treat an
  exception as a motif.
- **Layout was given, not seen.** Boxes came from a human. Pixel
  extraction reads colour and texture, but it cannot yet find the title
  block or read it — box detection and OCR are later work. Hand
  measurement does not scale past a handful of pieces, which is exactly
  why that work matters. The hand path stays afterwards, as the
  correction layer. Corrections are where taste lives.
- **The pixels are rasterised, not scanned.** `renderSamplePixels` draws
  text as ink bars, so the texture reading (0.467) measures bar edges,
  not paper grain, and the fifth palette colour is red bars averaging
  with paper. Honest artefacts, labelled as such.
- **Generation uses six archetypes.** Informed by the tokens, dressed by
  them — but chosen from a list, not composed freely from rules. The
  grammar is real and shallow. Both halves of that sentence matter.
