# Snoot

**Readers should be able to copy the complete example that Snoot checked.**

The [architecture and delivery plan](ARCHITECTURE.md) translates this promise into acceptance tests. The [review record](REVIEW.md) documents the decisions behind it.

When a maintainer changes an API, Snoot should point to the first broken line in the documentation while they edit. CI should catch the same mistake. The published reference should show the example that passed, including the result the reader can expect.

The name comes from David Foster Wallace’s term for someone unusually particular about language usage. Snoot is particular about the promises we make in code examples.

This is a design proposal. The experiments below establish feasibility for parts of it. The CLI, editor integration and authoring conventions are proposed interfaces.

## One example, three uses

````ts
/**
 * Returns twice the input.
 *
 * @param n - The number to double.
 * @returns Twice the value of `n`.
 *
 * @example Doubling a number
 * ```ts
 * import { double } from "@acme/math"
 *
 * const answer = double(21) // => 42
 * //    ^? number
 * ```
 *
 * @example Strings are rejected
 * ```ts compile_fail
 * import { double } from "@acme/math"
 *
 * // expect-error TS2345
 * double("21")
 * ```
 *
 * @public
 */
export function double(n: number): number {
  return n * 2
}
````

If `double` starts accepting strings, the second example fails because the promised diagnostic disappeared. If the implementation starts adding two, the first example fails with expected 42 and received 23. If the declaration changes to return `any`, the inferred-type assertion fails even if the value is still 42. If the export disappears, **both examples fail**. A broken import must never satisfy a negative test.

In the editor, completing `double` should consult the same unsaved project the maintainer is editing. Go to definition should land on the public declaration. In the reference, the second example should carry a visible explanation that TypeScript rejects the call.

## Command line

| Proposed command | Contract |
| --- | --- |
| `snoot check` | Discover examples, check inferred types and verify expected diagnostics using the workspace compiler, TypeScript 6.0.x or 7.1.x. Never execute example bodies. |
| `snoot test` | Run the same checks, then execute eligible examples. A failed check blocks execution. |
| `snoot test --runtime bun` | Run the same examples through a named runtime adapter. |
| `snoot test --only "Doubling"` | Run the examples whose title or file contains the text. `check` accepts it too. Finding none is an error. |
| `snoot doc` | Produce a Markdown API reference and verify example coverage. Never execute examples. |
| `snoot lsp` | Serve standard LSP over stdio and manage one TypeScript 7.1.x server per proxy instance. |

Select a runtime explicitly in project configuration or on the command line. Without one, `test` should explain how to choose. The runtime running Snoot itself must not silently determine which runtime a package claims to support.

Report the TypeScript version, project and resolution conditions. Report counts for discovered, checked, executed, expected failures and ignored examples. Also count the code fences that Snoot did not select, by language, so that an unchecked `tsx` example is visible. An option makes chosen languages fail the run. Distinguish “nothing discovered” from “all passed.” CI should fail on an empty selection unless explicitly allowed. Every failure should include the original path, line, column, example title and phase. A runtime failure also identifies the adapter.

## What a fence means

Follow [rustdoc](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) in making the ordinary case executable and exceptions visible.

| Fence | Static contract | Execution contract |
| --- | --- | --- |
| `ts` | No unexpected diagnostics | Finish successfully and satisfy all assertions |
| `ts no_run` | Same checks as an ordinary example | Never run |
| `ts compile_fail` | Match every expected diagnostic and reject extras | Never run |
| `ts should_throw` | Same checks as an ordinary example | The marked expression must throw or reject with the specified error class |
| `ts ignore` | Skip type checking and record a required reason | Never run |

Accept `typescript` as an alias for `ts`. Require one mode at most. Reject unknown modes, malformed assertions, unclosed selected fences and missing ignore reasons. For example, `ts ignore reason="requires proprietary hardware"` stays visible in the coverage report. Recognize Effect’s `import.meta.vitest` in the fence’s opening line as a migration marker for an ordinary runnable example. It does not select Vitest or introduce its globals.

### Values and errors

- **Value assertions.** A trailing `// => expression` on an expression statement or a single initialized `const` compares the observed value to a TypeScript expression in the same scope. Evaluate the subject once, then the expectation once. Use explicit `await` for promises. Start with `Object.is` for primitives and structural equality for arrays and plain records. A project can also turn on comparison of `Option`, `Result` and `Exit` from Effect, and of `Result` from neverthrow. Snoot then uses the project's own copy of the library. Values from fp-ts need no setting, because its `Option` and `Either` are plain records. Reject unsupported comparisons with a clear message. Never compare pretty-printed strings as a substitute for equality.
- **Type preservation.** Check the original example first. Also check the expectation in scope without letting its type influence inference for the subject. Preserve the original declaration and contextual typing. Point errors in the expectation at the comment text. A plain example without assertions still checks compilation and successful execution.
- **Inferred types.** A `// ^? Type` marker under a binding asserts the inferred type at the caret. Compare types for identity in the example’s scope. A change to `any` must fail an expectation of `number`, and so must a dropped optional property. Aliases that display differently may still agree. Compiler display snapshots are outside v1.
- **Negative examples.** In `compile_fail`, bind each `// expect-error TSnnnn` to the following statement, including multiline calls. For finer control place `// ^ expect-error TSnnnn` under the offending token. Require at least one expectation and a distinct matching diagnostic for each. Fail on wrong, extra or missing diagnostics, broken imports and suppression directives. See the [matching rules](ARCHITECTURE.md#checking-and-assertions).
- **Expected throws.** In `should_throw`, mark exactly one final expression, for example `parse("bad") // throws SyntaxError`. Use explicit `await` for a rejection. Match a supported built-in error class. The message is optional: `// throws SyntaxError: Unexpected token...` also checks the text, and a trailing `...` accepts any ending. Without it, the whole message must match. Loading, setup, teardown, harness failures and timeouts cannot satisfy the expectation. Keep imports outside the marked expression. This checks the observed exception, not its underlying cause.
- **Isolation.** Each fence is an independent module with explicit imports, bindings and top-level await. No implicit previous fence, enclosing private names, test globals or automatic imports. Lines prefixed with `# ` participate in checking and execution but may be collapsed for display. Always expose the complete source, with those prefixes removed. For a real line that starts with `# `, such as a heading inside a template string, write `## `. Snoot removes one `#`. A line that starts with more than one `#` always loses exactly one. Keep imports readers need visible.

## TSDoc and publication

Use [Microsoft’s TSDoc conventions](https://tsdoc.org/pages/tags/example/) for the authoring surface. An `@example` block can have a title, prose, several independent TypeScript examples and output fences. Treat TypeScript fences inside it as selected by default. Support explicitly configured Markdown and MDX guides through the same example model. Leave unrelated prose, shell sessions and output blocks alone. Never evaluate MDX to discover examples.

Parse real source comments with TypeScript and `@microsoft/tsdoc`. Read the first word of a fence as its language and the rest as Snoot metadata. Preserve the exact range of every retained line, including indentation, JSDoc stars, hidden prefixes and leading blanks. Use a Markdown-aware parser for guides. Report ambiguous or malformed selected examples at their source.

For the public reference, preserve declaration comments and use [API Extractor’s document model](https://api-extractor.com/pages/setup/generating_docs/) to identify exported declarations. Begin with API Documenter’s Markdown output. Track the originating declaration, overload signature and source example through rendering, including re-exports. Use ordinals only for display. Then compare the displayed code against the source after permitted transformations. Report unmatched or ambiguous examples. A declaration file is useful for identifying the public surface, but diagnostics belong in the author’s source.

The renderer keeps visible imports and `// =>` results, removes harness code and test directives, emits plain `ts` fences for highlighting, and labels intentionally invalid or throwing examples. Explain the expected diagnostic in prose. Preserve titles and reasons for skipped examples. A copy action must return the full checked source including setup. In Markdown, include a labeled, expandable full fence when setup is hidden. If a renderer cannot provide both views, show the full version. Label ignored examples as unchecked. A complete negative example intentionally fails compilation. Never claim execution from a documentation build alone. CI should run checks and tests on the same revision before publishing.

## Shared implementation

Snoot has a [decision core](ARCHITECTURE.md#decision-core): pure, total functions decide what an example means and whether it passed. Parsers, compilers, processes and editors stay outside. The core uses `Option` and `Result` from the [`effect` package](https://effect.website). Code around the core uses the same package to run processes, enforce timeouts and cancel superseded requests. Code that runs inside a user's example never loads it.

Discovery produces an immutable record for each fence. The CLI, renderer and editor consume the same records.

| Data | Purpose |
| --- | --- |
| Source URI, revision, declaration, title and fence range | Identify the example and discard stale results |
| Original text, mode, assertions and directives | Define the author’s contract |
| Owning tsconfig, package and virtual module path | Resolve types and imports in the intended project |
| Bidirectional span mappings | Translate cursor positions, edits, diagnostics and stack frames |

Give each example a collision-free virtual sibling path beside its document. Keep the path stable while editing. Use the owning project’s compiler options, package boundaries, module resolution and project references. Force each example into module scope. Check that the virtual file actually belongs to the intended configured project. If a guide falls outside it, require an explicit project association or report the mismatch. Silently falling back to an inferred project can change the answer.

Map original text to checked TypeScript, then compose that map with any execution transform. Account for UTF-16 offsets, negotiated LSP position encoding, CRLF, non-ASCII input and stripped prefixes. Generated helpers have no editable source range. Refuse edits that cannot be mapped safely. Map local definitions back into the comment and leave real external targets intact.

For CI, group examples by project and reuse a checker across the group. Include a separate consumer fixture that imports the built package through its public exports. A source alias can make an example pass even when the published package is missing a declaration or runtime entry point.

## Runtime independence

The core owns discovery, type expectations, assertion semantics and source mappings. It must not depend on a particular test runner. The first CLI can run on Node while targeting **Node, Bun and Deno** as separate execution environments.

Check three things independently. Project checking uses the source project. Consumer checking resolves the built package from a separate consumer under declared type-resolution conditions. Runtime tests execute actual target builds. Different builds may legitimately implement the same contract. Record the selected contexts and test observable behavior for each.

Each adapter receives an execution plan with the module, source map, working directory, resolution context and timeout. It starts an isolated process, runs the same assertion helper and reports structured outcomes separately from user stdout and stderr. Begin with a fresh process per runnable example. Pool only after fixtures demonstrate that module caches, globals and outstanding work cannot leak across examples.

Keep runtime resolution honest. A TypeScript path alias or a Node-only import may type-check and still fail under Deno. Report that as an adapter-specific failure. Never silently retry under another runtime. Exercise portable examples under every declared runtime in CI. Runtime-specific examples must declare their targets and appear in coverage reports.

Doctests run project code with the permissions of their runner. Process isolation prevents accidental state sharing and is not a security sandbox. Keep editor requests, discovery and documentation generation free of example execution. Do not grant extra runtime permissions automatically.

## One TypeScript server in the editor

Use a transparent proxy for clients that can choose their language server command. Configure `snoot lsp` **in place of** the editor’s ordinary TypeScript server command. Starting both independently would lose the main benefit.

```text
Editor
  │ standard LSP over stdio
  ▼
Snoot proxy ─── ordinary LSP traffic ───► TypeScript 7.1.x language server
  │                                              │
  └── API session over a private pipe ────────────┘
                                                 │
                                      Live project snapshot
                                                 │ derive
                                      Virtual example overlay
```

1. Start the workspace’s compatible `tsc --lsp --stdio`. Forward initialization, capabilities, workspace configuration, file notifications and server-to-client requests. Maintain a versioned mirror of open text for locating examples. Forward original document changes unmodified.
2. After initialization, issue `custom/initializeAPISession` on the same upstream connection. Keep internal request IDs separate from client traffic. Use the matching SDK’s `API.fromLSPConnection` from `typescript/async` to attach to the returned pipe.
3. For the current document revision, obtain `getCurrentLanguageServerSnapshot()`. Derive a snapshot with `base.update`, a `createFileSystemLayer` from `typescript/fs` and virtual paths in `openFiles`. Keep synthetic changes in the derived snapshot. Never inject doctest files into the editor’s canonical open documents.
4. Preserve ordinary request semantics while translating protocol identifiers where needed. Inside an example, translate the cursor, query the derived project and translate the result back. Start with member completion, semantic diagnostics and go to definition. Resolve aliases and distinguish definitions in the example from definitions in the actual package.
5. Merge diagnostics by URI and revision. Support both push and pull clients without erasing ordinary TypeScript errors. Clear stale diagnostics when a fence disappears. Keep related locations and diagnostic codes. Prevent internal URIs, generated helpers and unmapped edits from reaching the editor.
6. Cancel superseded work, drop stale results and dispose snapshots after in-flight requests release them. Bound caches by project and revision. Invalidate on dependency or configuration changes as well as local edits. Reconnect after server restart. Forward shutdown and terminate child processes cleanly.

The [TypeScript 7.1 snapshot API](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) makes sharing live state possible. It does not guarantee zero extra memory or checker work. Measure cold start, completion latency, resident memory and retained snapshots on a large workspace against unproxied TypeScript. Avoid rebuilding an overlay on every cursor movement.

### Compatibility boundaries

The editor-facing protocol is standard LSP. The upstream API session is TypeScript-specific. Detect incompatible versions or missing session support, preserve ordinary editing and report that doctest intelligence is unavailable. A separately configured fallback is permissible only by explicit opt-in. Never silently start a second compiler. Keep `snoot check` usable outside the editor.

Clients that allow an executable override should need only configuration. Some editors own the server launch or suppress completion triggers in comments. A thin launcher or grammar extension may be useful there. Test manual and automatic completion separately. A proxy cannot answer requests the editor never sends. Markdown and MDX need explicit document routing alongside the editor’s existing language support.

Semantic tokens can improve highlighting where clients request and honor them. Later work includes merging token streams, auto-import edits, rename and references. In particular, a rename initiated outside a comment must find references inside it. Do not advertise cross-example refactoring until edits can be validated atomically.

## Evidence and open questions

| Local experiment | What it established |
| --- | --- |
| TypeScript 7.1.2, one native LSP process | A derived virtual module observed an unsaved export, returned a completion, reported TS2322 and resolved a property declaration in the original file. The virtual file was absent from the live project lookup. |
| In-process proxy harness | Concurrent ordinary and example completion requests both returned the unsaved property. The harness used known positions. Full proxy transport and real editor integration remain untested. |
| TypeScript 7.1.2 content mapper | Registration for `.ts` failed with TS18066 because the extension is built in. [Content mappers](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html) remain worth exploring for guides. |
| TSDoc 0.17.1, API Extractor 7.61.3 and API Documenter 7.30.25 | Two titled examples survived generation. TSDoc returned `ts compile_fail` as one language string. The renderer preserved directives verbatim, so Snoot must interpret and clean them. |
| Node 26.6.0, Bun 1.5.0 and Deno 2.9.10 | Node and Bun ran a deliberately ill-typed example successfully. Deno checked an invalid argument but executed a fence marked `no_run`. Snoot must enforce its own type and execution phases. |

The most important unresolved questions are how much state large derived projects reuse, how to preserve runtime resolution for virtual siblings without writing into source trees, and which clients can deliver all three core editor features through configuration alone.

## First release criteria

The initial release includes check, test, documentation generation and the editor proxy. Inferred-type assertions ship with checking. The editor scope is diagnostics, safe completion and go to definition. Filter suggestions that require unsupported edits. Separate-server fallback is optional and deferred. See the [milestones](ARCHITECTURE.md#delivery-and-evidence).

1. **Prove the source contract.** A single fixture package contains the two examples above, a hidden setup line, a throwing example, a check-only example and a documented exemption. Break the return value, widen the signature and remove the export separately. Verify the exact original positions and that failures occur for the intended reasons.
2. **Prove portability.** Run identical portable fixtures under Node, Bun and Deno. Include relative imports, duplicate local names across fences, top-level await, timeout, failed import and a side effect that must never occur during checking or rendering.
3. **Prove publication.** Generate the public reference from that package. Compare every published example with the tested source after display transformations. Exercise overloads, re-exports, output fences and multiple titled examples.
4. **Prove editor behavior.** Replay real LSP traffic and test all four editors. Verify unsaved dependency edits, ordinary and embedded completion, diagnostic clearing, navigation, cancellation and restart. Confirm one upstream TypeScript process and measure the cost of overlays before claiming a performance win.

## Prior art

[Knuth’s literate programming](https://cs.stanford.edu/~knuth/lp.html) motivates keeping explanation and implementation together. [Rustdoc](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) sets the standard for executable examples. [Deno](https://docs.deno.com/runtime/test/doc_tests/) demonstrates per-example modules. [Effect doctest](https://unpkg.com/@effect/doctest@4.2.2/README.md) supplies the inline assertion convention, while [Effect docgen](https://unpkg.com/@effect/docgen@4.2.2/src/Core.ts) demonstrates checking examples during documentation generation. [Literate TS](https://github.com/danvk/literate-ts) and [Twoslash](https://twoslash.netlify.app/refs/notations) inform future assertions about inferred types.
