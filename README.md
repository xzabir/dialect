# dialect

A visual identity is not a folder of templates. It is a grammar.

Templates tell you where the headline went last time. A grammar tells you
what kind of headline this identity permits, how close it may sit to the
margin, which colours are allowed to argue with each other, and what has to
stay quiet so the loud part reads as loud. Two posters from the same identity
rarely share coordinates. They share decisions.

`dialect` is an attempt to compile those decisions. Feed it measurements from
posters, photographs, type specimens, or editorial layouts — where things
sit, how big they are relative to each other, which colours recur and in what
proportion — and it extracts a small, programmable design system: composition,
spacing, colour behaviour, texture, and type hierarchy as tokens. From that
system it generates new compositions that are structurally related to the
sources without being copies of any one of them. Cousins, not clones.

## What gets extracted

Not "a palette and a font." Those are ingredients. Dialect is interested in
behaviour:

- **Composition** — where mass collects on the page. Does the work hug the
  left margin and leave the right side empty? Is there one dominant block, or
  a field of small ones? How much of the surface is allowed to be nothing?
- **Spacing** — the intervals things keep from each other, and whether those
  intervals come from a scale (8, 16, 32…) or from a looser, more optical
  rhythm. Margins are a statement about confidence; dialect records them.
- **Colour behaviour** — not just which colours appear, but the roles they
  play. A red that is an accent on every poster is a different rule from a
  red that floods the background once. Dialect keeps the
  background/foreground/accent pairings the corpus actually used, so an
  inversion that happens once is recorded as a possibility, not averaged
  away.
- **Texture** — grain, flatness, contrast, edge quality. A photocopied gig
  poster and a Swiss annual report may share a grid and still be speaking
  different languages. This is the part v0.1 understands least (see below);
  it is named here because a grammar that ignores surface will keep
  producing layouts that are correct and somehow wrong.
- **Type hierarchy** — the ratios between sizes, the weights in play, and how
  many levels of voice the identity actually uses. Most identities have
  three. The ones that claim seven usually have three and some noise.

## The token file

Extraction produces plain JSON, because a design system you cannot diff,
version, or argue with in a pull request is just a mood board with pretensions.

```json
{
  "palette": ["#f2efe9", "#141414", "#d92323", "#e7e1d5"],
  "pairs": [
    { "background": "#f2efe9", "foreground": "#141414", "accent": "#d92323" },
    { "background": "#141414", "foreground": "#f2efe9", "accent": "#d92323" }
  ],
  "spacingUnit": 8,
  "marginRatio": 0.08,
  "typeScale": { "base": 16, "ratio": 1.143, "sizes": [14, 16, 18, 21, 24, 27] },
  "alignment": {
    "dominant": "left",
    "weights": { "left": 0.667, "center": 0.167, "right": 0.167 }
  },
  "columns": 6,
  "ruleWeight": 3,
  "blocksPerPoster": 5,
  "blockKinds": { "title": 0.2, "body": 0.2, "caption": 0.2, "rule": 0.167 },
  "sourceCount": 6
}
```

The palette is ordered by use — backgrounds count double, because they cover
the most area — and `pairs` preserves the background/foreground/accent
combinations the corpus actually used, including its inversions. A palette
alone would tell you a red exists; pairs tell you it is never the ground.
Margins are a ratio of page width, so they survive being applied at another
size, and alignment is a set of weights rather than a single verdict, because
"mostly left, occasionally centred for the quiet one" is a real habit. Nothing in the file is
magic: every number is a claim about the source work that you can inspect,
override, or delete. Hand-editing tokens is a supported workflow, not a hack.
If the extracted margin feels timid, raise it and regenerate — that
argument between measurement and taste is the whole point.

## Generating relatives

Generation is seeded, deliberately. A seed is not a slot machine; it is a
name for a particular arrangement of the grammar's choices.

```js
import { extractSystem, generateLayouts } from './src/dialect.js';

const system = extractSystem(posters);
const layouts = generateLayouts(system, {
  count: 12,
  seed: 'zurich-1962',
  headline: 'Form & Field',
  body: 'Works on paper, steel and projected light.',
});
```

The same system and the same seed always produce the same layouts, element
for element. Change the seed and the grammar makes different choices — a
headline that sat top-left may drop to the baseline, the accent may move from
a rule to a block — while the margins, scale, colour pairings, and hierarchy
hold. That is the test of whether an identity was really extracted: the
variants should feel related before you can say why.

Each generated layout lives in a fixed 600×800 coordinate space and carries
its colours, margin, alignment, and a list of blocks (`kind` — title, body,
caption, meta, rule, accent, image — plus `x`, `y`, `w`, `h`, and where
relevant `text`, `size`, `shape`, or `pattern`), every block guaranteed to
sit inside the page. Dialect generates structure, not finished artwork. What
you render into those boxes — real type, photography, print texture — is
still your job, as it should be.

Because generation is deterministic, a seed can go in a commit message, a
client email, or a filename (`poster-zurich-1962.svg`) and anyone can reproduce
exactly the composition under discussion. Randomness you cannot replay is
just weather.

## Input, for now

v0.1 does not look at images. You supply measurements: for each source piece,
its colours by role, its margin and spacing, its alignment habit, its type
sizes, and the boxes its blocks occupy.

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
  // …more pieces from the same identity
];
```

Missing fields fall back to defaults, so a partial description still
compiles — but it compiles into a system partly invented by the defaults, so
measure what you can. Three to ten pieces from one identity is a good corpus.
One poster is an anecdote: dialect will still extract a system from it, but
it will be a system of one, and the generated work will show it. With no
argument at all, `extractSystem()` compiles the built-in sample set — six
posters from an imaginary exhibition series — which is the fastest way to see
the shape of the thing.

See [`examples/swiss-posters.md`](examples/swiss-posters.md) for a worked
example, including where the extraction gets things wrong.

## API

```js
import { extractSystem, generateLayouts, seededRandom } from './src/dialect.js';
```

- `extractSystem(posters)` → a token object like the one above. Pure: the
  same posters always yield the same system, and the posters are not
  mutated. Called with no argument, it compiles the built-in sample set
  (also exported as `SAMPLE_POSTERS`, with `POSTER_WIDTH` / `POSTER_HEIGHT`
  for the 600×800 space).
- `generateLayouts(system, { count, seed, headline, body })` → an array of
  layouts. `count` defaults to 12, `seed` to `'dialect'`, and the headline
  and body to placeholder copy. Every block lies within the page.
- `seededRandom(seed)` → a function returning numbers in `[0, 1)`. Seeds may
  be strings or numbers; the same seed replays the same sequence. Exported
  because generation built on a hidden random source cannot be debugged,
  cited, or trusted.

## Honest status: v0.1

This is a first sketch of the compiler, not the compiler.

- No image ingestion yet. Colours and boxes are measured by hand (or by your
  own scripts) and passed in as data.
- Texture is not extracted at all yet. Grain, stock, and print quality are
  part of an identity and currently invisible to the compiler; image blocks
  carry only a placeholder pattern name.
- Generated layouts are structural. There is no renderer, no real typography,
  no image placement. You get boxes with roles and colours.
- The grammar is shallow: alignment weights, block rhythm, hierarchy, colour
  pairings. Generation chooses among a handful of structural templates
  informed by those tokens rather than composing freely from rules, and it
  does not yet understand, say, that a diagonal in the source work is a motif
  rather than an accident.
- Colour is hex in, hex out. No perceptual colour space, no print gamut, no
  opinion about your red going muddy on uncoated stock. Yet.

What does work: extraction is deterministic, the palette and its pairings
reflect the corpus, generation is replayable by seed, and layouts respect
the page. The tests in `test/` pin down exactly those claims —
no more, because claiming more would be marketing.

## Roadmap

1. **Image ingestion.** Point dialect at a folder of posters and let it
   measure colours and blocks itself, with the hand-measured path kept as the
   correction layer. Extraction you cannot correct is extraction you cannot
   trust.
2. **Token export.** CSS custom properties and a Figma variables export, so a
   compiled identity can live where design work actually happens instead of
   in a JSON file only this repo reads.
3. **Richer grammar.** Motifs, diagonals, image-to-type ratios, rules about
   what may touch what. The interesting part of an identity is usually a
   prohibition.
4. **A renderer for proofing.** Ugly on purpose: flat colour, placeholder
   type, just enough to judge whether a generated composition belongs to the
   family before anyone opens a layout tool.
5. **Corpus tooling.** Diff two systems, merge two identities and see where
   they fight, track how an identity drifts across years of work.

## Running the tests

```sh
node --test
```

No dependencies. Node's built-in test runner is enough for a library this
size, and keeping it that way is a design decision, not an oversight.

## Licence

MIT. See [LICENSE](LICENSE). Take the grammar, argue with it, make it yours.
