# Dependencies

Each package has an exact version in its `package.json`.

| Package | Version | Where | Why |
| --- | --- | --- | --- |
| effect | 4.2.2 | root | The core uses its `Option` and `Result`. The outer layers use it to run processes and to cancel work. The Skills session reports that `Effect.forEach` with limited concurrency could run an item twice in 4.2.1. |
| typescript | 7.1.2 | root | Snoot is built on its API. |
| vitest, @effect/vitest | 5.1.2, 4.2.2 | root, development | Tests |
| @types/node | 26.6.12 | root, development | Types for the outer layers and the gates. The core does not see them. |
| prettier | 3.10.3 | root, development | Format and line width |
| eslint, @eslint/js, typescript-eslint, eslint-plugin-functional, typescript | 10.16.0, 10.0.1, 8.74.0, 10.0.1, 6.0.3 | `tools/lint`, development | The versions that the vendored lint rules were checked with |
| typescript | 7.0.2 | `tools/tsdoc`, development | The TSDoc gate needs `typescript/unstable/async`, which 7.1 does not have. |

The vendored lint rules were checked with effect 4.2.1. Their fixtures and
their list of Effect modules also pass here with 4.2.2.
