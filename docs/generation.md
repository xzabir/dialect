# Generation

Generation is the grammar making choices. Margins, scale, pairings and
hierarchy hold; arrangement varies. If the variants feel related before you
can say why, extraction worked.

```ts
import { generateCompositions } from '../src/index';

const compositions = generateCompositions(
  tokens,
  {
    headline: 'Form & Field',
    body: 'Works on paper, steel and projected light. Twelve artists, one room.',
    caption: 'OPEN DAILY 10–18',
    meta: 'No. 01 — SERIES',
  },
  { seed: 'zurich-1962', count: 12 },
);
```

Generation is constraint-based, not template-stamping. Each composition
is assembled block by block on the extracted grid: a block declares the
column spans it may occupy and the vertical zone it prefers, candidate
placements are drawn from the seeded rng, and a candidate is accepted
only if it sits inside the margins, snaps to column edges, and clears
every block already placed. Optional blocks that cannot be placed are
dropped rather than overlapped; required blocks shrink down the type
scale until they fit.

## Seeds

Deterministic, deliberately. Same tokens, same seed, same compositions,
element for element, on any machine. A seed is a name for one arrangement
of the grammar's choices — cite it in a commit message, a client email, a
filename. `seed: 'basel-1957'` is a different set of decisions from the
same rules.

Composition _i_ is forked from `seed:i`, so asking for more compositions
never reshuffles the first ones — count is a prefix, not a new roll. Each
composition's numeric `seed` is the hash of that label; the label itself
rides along in the measured detail (`seedLabel`).

Underneath: mulberry32, seeded from a string hash. Exported as
`seededRandom(seed)` and `createRng(seed)` for anyone building on top.

## Options

`generateCompositions(tokens, content, options)` — or the positional
form `generateCompositions(tokens, content, seed, count)`.

| Option             | Default       | Notes                               |
| ------------------ | ------------- | ----------------------------------- |
| `seed`             | `'dialect'`   | String or number.                   |
| `count`            | `12`          | Compositions to generate.           |
| `width` / `height` | `600` / `800` | The composition's coordinate space. |

Content: `headline` (set in caps; long headlines step down the type
scale to fit), `body`, `caption`, `meta`. A bare string is taken as the
headline. Partial tokens are tolerated — generation normalises what it
is handed and falls back to neutral values for what is missing — but a
system compiled from your corpus will always argue better than a
half-empty object.

## Composition shape

```ts
interface Composition {
  seed: number;
  width: number; // 600 by default
  height: number; // 800 by default
  background: RGB;
  elements: CompositionElement[];
}

interface CompositionElement {
  kind: 'headline' | 'body' | 'image' | 'rule';
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string; // headline/body
  color: RGB;
  fontSize?: number; // from the token type scale
  align?: 'left' | 'center' | 'right';
}
```

The richer block list rides alongside as measured detail (`blocks`, with
`title`/`meta`/`caption`/`accent` kinds, shapes and patterns), together
with the pairing used, margin, alignment, archetype and title/body
sizes. Renderers that want the distinction read `blocks`; everyone else
reads `elements`.

Guarantees: every element lies inside the page, sits on the extracted
grid, and clears the others; text blocks clear each other by at least
one spacing unit. The tests pin all three.

## The six archetypes

Structure is chosen, then dressed in tokens. The tokens bias the choice
— a corpus heavy on image blocks gets image fields more often, a centred
habit gets the quiet archetype — but every archetype stays reachable.
Honest description: archetypes informed by the grammar, not free
composition from rules. Yet.

- **Masthead.** Meta line, rule, large title, accent block, body low.
- **Image field.** Title over a patterned block, caption underneath.
- **Quiet centre.** Everything gathers mid-page, centred regardless of
  habit. The exception that proves the alignment weights.
- **Index.** The body split into numbered lines under the title.
- **Split column.** A tall image field against a text column; side
  follows the alignment habit.
- **Foot.** The title anchors the baseline, air above it.

What the tokens control within an archetype: pairing, margin (ratio ±
one spacing unit), alignment sampled from the measured weights, title
size from the top of the scale, gaps in whole spacing units, rule
weight, gutter. What they do not control yet: which archetypes an
identity would refuse. That refusal list is the richer grammar on the
roadmap.

## Rendering

Dialect generates structure, not finished artwork — but it does export
one honest rendering: `exportSVG(composition)` writes a standalone SVG
with real text, escaped, in a Helvetica stack. Swap the typeface, place
real images in the image fields, and the boxes become a poster.

```ts
import { exportSVG } from '../src/index';

const svg = exportSVG(compositions[0]);
```

The demo draws the same compositions to canvas with flat colour and
placeholder type, which is enough to judge family resemblance and
nothing more. That restraint is deliberate: a polished renderer would
let weak grammar hide behind good typography.

## Judging output

Not "is this a good poster" — none of them is a poster yet. Ask instead:
does the family resemblance survive? Left-aligned mass, quiet ground, one
loud element, accent kept on a short leash. A variant that reads as some
other identity is diagnostic: a token is missing, or a weight is wrong.
Finding that rule is worth more than the variant.
