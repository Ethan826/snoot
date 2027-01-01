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

## @microsoft/tsdoc 0.17.1

Ethan Kent approved this package on 2027-01-01. [M1b4](tasks/m1b4-tsdoc-tags.md) will add it.

| Topic | Answer |
| --- | --- |
| Why | Snoot has to find tags by the rules of TSDoc, and this is TSDoc's own parser. Neither the standard library nor micromark knows these rules. |
| Alternatives considered | Our own rules, which differed from TSDoc and took three tasks. Reading every fence with this package, which we decline, because it does not find a fence of four backticks or of tildes. micromark reads those. |
| Vendoring | We would vendor it only to change its code, and we change nothing. A copy would also leave us to bring in each update by hand. Ethan Kent chose the dependency on 2027-01-01. |
| Footprint | It has no dependencies, and takes 3.0 MB in `node_modules`. It is a runtime dependency. The plan for the public reference already uses API Extractor, which reads comments with TSDoc. |
| Fit | Only `src/format` imports it, and the owner approved its name in the list in `tools/gates/core-imports.rule.js`. We use the positions of the block tags and of the fences that TSDoc finds. |
| Release cycle | Microsoft maintains it. Version 0.16.0 came out in November 2025, and 0.17.0 and 0.17.1 in September 2026. It is below 1.0, so an upgrade can change which tags Snoot sees. |
| Security | It has no install scripts. It runs in process. |
| License | MIT. |
| Pinning | The exact version, because a change in the parser changes what Snoot checks. |
