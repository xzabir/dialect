# Worked example: a Swiss-ish poster identity

This walks through compiling a small identity by hand, the way v0.1 requires:
measure first, extract second, generate third. The measurements below are
illustrative — invented pieces in the manner of mid-century Swiss exhibition
posters, not data taken from real posters. The point is the shape of the
workflow and, just as much, where it breaks.

## 1. Measure the corpus

Take three pieces that plainly belong to the same family. For each, note the
colours by role, the margin and spacing, the alignment, the type sizes, and
the boxes the main blocks occupy. A ruler on a printout and ten minutes is
enough; precision matters less than consistency.

```js
const posters = [
  {
    id: 'exhibition-a',
    width: 600,
    height: 800,
    background: '#f4f1ea',
    foreground: '#111111',
    accent: '#d92b1f',
    margin: 48,
    spacing: 24,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 84, subtitle: 28, body: 16, caption: 11 },
    blocks: [
      { kind: 'title', x: 48, y: 64, w: 420, h: 180, text: 'FORM', size: 84 },
      { kind: 'body', x: 48, y: 300, w: 300, h: 96, text: 'Works on paper.', size: 16 },
      { kind: 'accent', x: 48, y: 640, w: 96, h: 16 },
    ],
  },
  {
    id: 'exhibition-b',
    width: 600,
    height: 800,
    background: '#f4f1ea',
    foreground: '#111111',
    accent: '#d92b1f',
    margin: 48,
    spacing: 16,
    columns: 6,
    align: 'left',
    ruleWeight: 3,
    type: { title: 72, subtitle: 26, body: 16, caption: 11 },
    blocks: [
      { kind: 'title', x: 48, y: 72, w: 380, h: 160, text: 'FIELD', size: 72 },
      { kind: 'body', x: 48, y: 280, w: 280, h: 96, text: 'Twelve artists.', size: 16 },
      { kind: 'caption', x: 48, y: 720, w: 300, h: 16, text: 'OPEN DAILY', size: 11 },
    ],
  },
  {
    id: 'programme-c',
    width: 600,
    height: 800,
    background: '#111111',
    foreground: '#f4f1ea',
    accent: '#d92b1f',
    margin: 40,
    spacing: 24,
    columns: 4,
    align: 'left',
    ruleWeight: 2,
    type: { title: 64, subtitle: 24, body: 15, caption: 11 },
    blocks: [
      { kind: 'title', x: 40, y: 240, w: 460, h: 140, text: 'NIGHT', size: 64 },
      { kind: 'body', x: 40, y: 430, w: 320, h: 80, text: 'Late opening.', size: 15 },
    ],
  },
];
```

Already, before any code runs, the corpus is confessing: everything starts
at the same left margin, the headline always leads, body text is always
around 16, and the red is always the accent, never the ground — even on the
one poster that inverts black and off-white. That consistency *is* the
identity. Dialect's job is to write it down as numbers.

## 2. Extract the system

```js
import { extractSystem } from '../src/dialect.js';

const system = extractSystem(posters);
```

For the corpus above, that gives:

```json
{
  "palette": ["#f4f1ea", "#111111", "#d92b1f"],
  "pairs": [
    { "background": "#f4f1ea", "foreground": "#111111", "accent": "#d92b1f" },
    { "background": "#111111", "foreground": "#f4f1ea", "accent": "#d92b1f" }
  ],
  "spacingUnit": 8,
  "marginRatio": 0.08,
  "typeScale": { "base": 16, "ratio": 1.625, "sizes": [10, 16, 26, 42, 69, 112] },
  "alignment": { "dominant": "left", "weights": { "left": 1, "center": 0, "right": 0 } },
  "columns": 6,
  "ruleWeight": 3,
  "blocksPerPoster": 2.67,
  "blockKinds": { "title": 0.375, "body": 0.375, "accent": 0.125, "caption": 0.125 },
  "sourceCount": 3
}
```

Read it as claims, and argue with the ones that are wrong:

- The margin ratio (0.08 of the page width) is real — it is the left edge
  every block shares, expressed so it survives a change of size. Good.
- The palette is ordered by use, backgrounds counting double because they
  cover the most area, and `pairs` keeps the inverted poster as a legitimate
  combination rather than averaging it away. The red being accent in both
  pairs is exactly the kind of rule a template folder would never tell you.
- The type scale is where it gets shaky. Base 16 is right, but a ratio of
  1.625 is an artefact of a tiny corpus: with sizes at 11, 15–16, 24–28,
  and 64–84, the steps between clusters look like one dramatic ratio. A
  human would say "headline: large, roughly 4–5× body, flexing to fit the
  words." Dialect does not know that yet. More pieces, or hand-editing the
  ratio down, both help — the token object is yours to argue with.

## 3. Generate relatives

```js
import { generateLayouts } from '../src/dialect.js';

const layouts = generateLayouts(system, {
  count: 12,
  seed: 'zurich-1962',
  headline: 'Form & Field',
  body: 'Works on paper, steel and projected light. Twelve artists, one room.',
});
```

You get twelve structural layouts in a 600×800 space: title, body, caption,
rule, accent, and image blocks placed inside the page, using the extracted
colour pairings, margin, alignment habit, and type scale. Seed
`'zurich-1962'` always yields the same twelve, so a layout worth discussing
can be cited by seed and reproduced exactly. Try `seed: 'basel-1957'` for a
different set of decisions from the same grammar.

What to look for when judging them: not whether any single layout is a good
poster — none of them is a poster yet — but whether the family resemblance
survives. Left-aligned mass, quiet ground, one loud element, red kept on a
short leash. If a variant reads as belonging to some other identity, the
tokens are missing a rule, and finding that rule is more valuable than the
variant.

## Where this example cheats

- The corpus is three tidy, axis-aligned, flat-colour pieces. Real identities
  include photography, diagonals, overprinting, and one famous poster that
  breaks every rule the others follow. Dialect currently averages and takes
  medians; it does not yet know how to treat an exception as a motif.
- Texture is absent. These posters on matte stock with slight show-through
  are a different object from the same layout on glossy paper, and v0.1
  extracts nothing about surface at all.
- Measuring by hand does not scale past a handful of pieces, which is why
  image ingestion is first on the roadmap. The hand-measured path stays,
  though: it is the correction layer, and corrections are where taste lives.
