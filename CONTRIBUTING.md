# Contributing

Dialect is small on purpose. Keep it that way.

## Ground rules

- **No runtime dependencies.** Dev tooling (TypeScript, Vite, Vitest,
  ESLint, Prettier) is fine; the library that ships is dependency-free
  ES modules. A runtime dependency needs an argument stronger than
  convenience.
- **Pure core.** `src/core` and `src/exporters` take data and return
  data. No DOM (download helpers excepted, and they say so), no I/O, no
  hidden randomness. Same input, same output — that is the product.
- **Determinism is a feature.** Anything random runs on the seeded rng.
  If a change alters output for an existing seed, say so in the
  changelog. Seeds get cited in filenames and client emails.
- **Honest limits.** If a feature half-works, the README says which half.
  Do not document the roadmap as the present tense.
- **Tokens are an interface.** Renaming or reshaping a token breaks every
  saved system. Treat it as a breaking change and note it.

## Working on it

```sh
npm install
npm run dev          # the demo, with hot reload
npm run typecheck    # strict, covering src, playground, tests, examples
npm test             # Vitest
npm run lint
npm run format:check
npm run build        # library -> dist/
npm run build:demo   # demo -> dist-demo/
```

Node 20+. CI runs all of the above on Node 22.

## Tests

Pin claims, not implementation. The claims are: extraction is
deterministic and does not mutate input; pairings reflect the corpus;
generation replays by seed; every generated element sits inside the page
and on the grid; exported formats carry the tokens they promise.

A new extraction rule needs a corpus that proves it and, ideally, one that
breaks it. The breaking case is usually the interesting one — identities
live in their exceptions.

## Style

TypeScript, strict. Short functions. Comments explain _why_ — why
backgrounds count double, why the type ratio is measured role to role.
The code already says what. Prettier decides the rest; run
`npm run format` before pushing.

Prose follows the same rule as the posters: left-aligned, terse, one loud
element. British spelling. No exclamation marks doing the work of an
argument.

## Pull requests

- One change per PR. A grammar rule and a renderer are two PRs.
- State the corpus you tested against. "Works on the samples" is a start,
  not a proof.
- Update `CHANGELOG.md` under **Unreleased**, and the docs in `docs/` if
  tokens or generation behaviour moved.
- Screenshots of generated compositions help. Seeds help more: include
  the seed and anyone can reproduce the exact composition.

## Issues

Bug reports: the posters (or the token JSON), the seed, what you expected,
what the grammar did instead. A composition that reads as belonging to
some other identity is a valid bug — it means a rule is missing. Name the
rule if you can.
