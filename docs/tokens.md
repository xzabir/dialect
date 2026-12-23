# Tokens

Extraction produces one plain object. JSON in spirit: diff it, version it,
argue with it in a pull request. A design system you cannot diff is a mood
board with pretensions.

```ts
import {
  SAMPLE_POSTERS,
  extractTokensFromCorpus,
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

The contract fields — the shape every stage agrees on, defined in
`src/core/types.ts` — come out like this for the sample set:

```json
{
  "palette": [
    { "r": 242, "g": 239, "b": 233 },
    { "r": 20, "g": 20, "b": 20 },
    { "r": 231, "g": 225, "b": 213 },
    { "r": 217, "g": 35, "b": 35 },
    { "r": 220, "g": 59, "b": 59 }
  ],
  "background": { "r": 242, "g": 239, "b": 233 },
  "ink": { "r": 20, "g": 20, "b": 20 },
  "accent": { "r": 217, "g": 35, "b": 35 },
  "spacingUnit": 8,
  "typeScale": [10, 16, 25, 39, 61, 95],
  "alignment": "left",
  "gridColumns": 6,
  "texture": 0.467,
  "marginRatio": 0.08
}
```

Colours are RGB objects (`{r, g, b}`, 0–255) in the contract; `rgbToHex`
and `hexToRgb` convert. The texture reading here is honest about its
source: the samples are rasterised from flat blocks and ink bars, so the
grain measure reads the bar edges, not paper. Feed it real scans and it
reads the surface instead.

Alongside the contract, extraction keeps the measured detail it used:
`pairs` (per-piece colour roles, hex), `paletteHex`/`paletteWeights`,
`alignmentWeights`, `typeScaleDetail` (`{base, ratio, sizes}`),
`blockKinds`, `blocksPerPoster`, `ruleWeight`, `gutter`, `sourceCount`.
Generation reads the detail when it is there — pairings and alignment
weights especially — and `validateTokens` ignores it by design. Hand-edit
either layer; both are supported workflows.

## Field by field

| Token         | Type                            | How it is measured                                                                                                                                                                             |
| ------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `palette`     | `RGB[]`                         | Median-cut clusters over every source's pixels, ordered by area. Near-duplicates fold into one entry.                                                                                          |
| `background`  | `RGB`                           | The ground: what the edges of the pieces are made of, snapped to the nearest palette cluster.                                                                                                  |
| `ink`         | `RGB`                           | The main foreground — the colour that argues most with the ground.                                                                                                                             |
| `accent`      | `RGB`                           | The saturated colour that is neither ground nor ink. Used sparingly or it stops being one.                                                                                                     |
| `spacingUnit` | `number`                        | The classic grid unit (4–32) that explains the most measured gaps and margins. Not a strict GCD — one optical nudge should not collapse the rhythm to 1.                                       |
| `typeScale`   | `number[6]`                     | Sizes in px, ascending. Measured role to role within each piece (caption→body→subtitle→title), because pooling every size flattens the scale — 15 px and 16 px body text is noise, not a step. |
| `alignment`   | `'left' \| 'center' \| 'mixed'` | The dominant habit. Right-dominant or genuinely split corpora report `mixed` — generation may choose — with the measured weights kept in `alignmentWeights`.                                   |
| `gridColumns` | `number`                        | The simplest column grid that block starts and widths land on, with a prior toward six.                                                                                                        |
| `texture`     | `number`                        | Grain: high-frequency energy in the pixels. 0 is flat and clean, 1 is heavy grain.                                                                                                             |
| `marginRatio` | `number`                        | Median margin ÷ page width. A ratio, so it survives a change of format.                                                                                                                        |

Corpus structure is combined by median across pieces; colour is pooled
by area. One eccentric poster cannot drag the margin, and one red poster
cannot become the palette.

## Input shape

Each source supplies what it can:

```ts
interface CorpusSource {
  pixels?: Uint8ClampedArray | Uint8Array | number[]; // RGBA or RGB
  width?: number; // pixel dimensions
  height?: number;
  boxes?: MeasuredBox[]; // {kind, x, y, w, h, text?, size?, align?, ...}
  page?: { width: number; height: number }; // box coordinate space
}
```

Box kinds use the measured vocabulary — `title`, `body`, `caption`,
`meta`, `subtitle`, `accent`, `image`, `rule` — richer than the four
element kinds generation emits, because measurement sees more than
generation needs. Three to ten pieces from one identity is a good
corpus. One poster compiles into a system of one, and the generated
work will show it.

The two halves are also available separately, for when you only have
one kind of evidence:

```ts
extractTokensFromPixels(pixels, width, height); // colour, roles, texture
extractTokensFromLayout(boxes, page); // structure, Partial<...>
mergeTokens(pixelTokens, layoutTokens); // later wins, field by field
```

## Editing tokens by hand

Supported. Encouraged. Extraction is a first draft of the grammar; taste is
the edit.

```ts
tokens.marginRatio = 0.11; // braver margins
tokens.alignment = 'mixed'; // let generation choose per composition
```

Generation reads the object you hand it. Nothing is cached, nothing is
signed. If the extracted margin feels timid, raise it and regenerate — that
argument between measurement and taste is the whole point. `validateTokens`
returns a list of complaints about a hand-edited set; `isValidTokens` is
the boolean form; `defaultTokens()` is the neutral starting point.

## Export

```ts
import { exportCSSVariables, exportFigmaTokens, exportTailwind } from '../src/index';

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
  --font-size-3: 25px;
  --spacing-unit: 8px;
  --border-width-rule: 3px;
  --margin-ratio: 0.08;
  /* …and the measured detail, flattened the same way */
}
```

Every token is exported, pairings included — the inversions survive the
trip to CSS. Groups come in a fixed order, names sorted within each group,
so the same tokens always produce byte-identical output and diffs stay
readable. Lengths gain `px`; ratios and weights stay unitless. Sizes are
in the poster's coordinate space (600 × 800 by default) — scale them at
the point of use, or treat `--margin-ratio` as the portable part and
derive the rest. `exportTailwind` writes the same flattening as a Tailwind
theme object; `exportFigmaTokens` as Figma variables JSON
(`$type`/`$value` pairs).

## What tokens do not capture. Yet.

- **Layout from images.** Tokens describe composition only when boxes are
  supplied. Detecting those boxes — and reading the type in them with OCR —
  is roadmap, not present tense.
- **Prohibitions.** "Red never touches black." "Titles never centre."
  Absence is information; the current tokens record presence only.
- **Exceptions as motifs.** The one diagonal poster is averaged, not
  understood.
