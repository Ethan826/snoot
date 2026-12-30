# Dependencies

Each package has an exact version in its `package.json`.

| Package | Version | Where | Why |
| --- | --- | --- | --- |
| effect | 4.2.2 | root | The core uses its `Option` and `Result`. The outer layers use it to run processes and to cancel work. We do not use 4.2.1, because `Effect.forEach` can run an item twice there. It happens when the number of items at once is limited and one item wakes another. We ran the same program on both versions, and 4.2.2 ran each item once. |
| micromark | 4.0.3 | root | Reads Markdown in `src/format`, and gives the position of every fenced line. It has the MIT license and depends on 28 small packages, all with the same license. We also considered commonmark.js, but it gives the position of a whole fence and not of each line. If we wrote our own reader, we would have to decide many cases that the CommonMark specification already covers. Ethan Kent, the owner of Snoot, approved micromark on 2026-12-29. |
| typescript | 7.1.2 | root | Snoot is built on its API. |
| vitest, @effect/vitest | 5.1.2, 4.2.2 | root, development | Tests |
| @types/node | 26.6.12 | root, development | Types for the outer layers and the gates. TypeScript checks the core without these types. |
| prettier | 3.10.3 | root, development | Format and line width |
| eslint, @eslint/js, typescript-eslint, eslint-plugin-functional, typescript | 10.16.0, 10.0.1, 8.74.0, 10.0.1, 6.0.3 | `tools/lint`, development | The versions that the vendored lint rules were checked with |
| typescript | 7.0.2 | `tools/tsdoc`, development | The TSDoc gate needs `typescript/unstable/async`, which 7.1 does not have. |

The authors of the vendored lint rules checked them with effect 4.2.1. In this
repository, `bun run lint:rules` runs the same fixtures with 4.2.2 and compares
the list of Effect modules with the installed package. Both checks pass.
