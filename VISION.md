# Snoot

**Readers should be able to copy the complete example that Snoot checked.**

The [architecture and delivery plan](ARCHITECTURE.md) has the tests that show whether readers can do that. The [review record](REVIEW.md) has the decisions behind the design.

When a maintainer changes an API, Snoot should point to the first broken line in the documentation while they edit. CI should catch the same mistake. The published reference should show the example that passed, including the result the reader can expect.

The name comes from David Foster Wallace’s term for someone unusually particular about language usage. Snoot is particular about the promises that authors make in code examples.

This is a design proposal. We have tried parts of it, and the experiments are listed below. The CLI, the editor integration and the authoring conventions can still change.

## Two examples in a comment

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

If `double` starts accepting strings, the second example fails because the promised diagnostic disappeared. If the implementation starts adding two, the first example fails with expected 42 and received 23. If the declaration changes to return `any`, the inferred-type assertion fails even if the value is still 42. If the export disappears, both examples fail. Snoot must never count a broken import as the error that an author expected.

In the editor, when a maintainer completes `double`, the suggestions should come from the same unsaved project that the maintainer is editing. When a maintainer asks for its definition, the editor should open the public declaration. In the reference, the second example should have a visible explanation that TypeScript rejects the call.

## Command line

| Proposed command | Contract |
| --- | --- |
| `snoot check` | Discover examples, check inferred types and verify expected diagnostics using the workspace compiler, TypeScript 6.0.x or 7.1.x. Never execute example bodies. |
| `snoot test` | Run the same checks, then execute eligible examples. Do not run an example that fails a check. |
| `snoot test --runtime bun` | Run the same examples through a named runtime adapter. |
| `snoot test --only "Doubling"` | Run the examples whose title or file contains the text. `check` accepts `--only` in the same way. If no example matches, the command fails. |
| `snoot doc` | Produce a Markdown API reference and verify example coverage. Never execute examples. |
| `snoot lsp` | Serve standard LSP over stdio and manage one TypeScript 7.1.x server per proxy instance. |

The user selects a runtime in the project configuration or on the command line. If the user selects none, `test` explains how to choose. Snoot must not assume that a package supports the runtime that Snoot itself runs on.

Each report has the TypeScript version, the project, and the conditions that Snoot used to resolve imports. It also has these counts: examples found, checked, run, expected to fail, and ignored. Snoot also counts the code fences that it did not select, by language, so that a maintainer can see an unchecked `tsx` example. With an option, the user can list languages, and Snoot then fails if it finds a fence in one of them. The report must not say that all examples passed when Snoot found none. In CI, Snoot fails when it finds no examples, unless the user has set an option that accepts a run with no examples. For every failure, the report should include the original path, line, column, example title and phase. For a failure at run time, the report also says which runtime ran the example.

## What a fence means

Follow [rustdoc](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html): run an ordinary example by default, and have the author mark each exception on the opening line.

| Fence | Static contract | Execution contract |
| --- | --- | --- |
| `ts` | No unexpected diagnostics | Finish successfully and satisfy all assertions |
| `ts no_run` | Same checks as an ordinary example | Never run |
| `ts compile_fail` | Match every expected diagnostic and reject extras | Never run |
| `ts should_throw` | Same checks as an ordinary example | The marked expression must throw or reject with the specified error class |
| `ts ignore` | Skip type checking and record a required reason | Never run |

Accept `typescript` as an alias for `ts`. Require one mode at most. Reject unknown modes, malformed assertions, unclosed selected fences and missing ignore reasons. Snoot fails the run when it rejects a fence. Otherwise an author could mistype a word and not notice that Snoot no longer checks the example. For example, `ts ignore reason="requires proprietary hardware"` stays visible in the coverage report. Recognize Effect’s `import.meta.vitest` in the fence’s opening line as a migration marker for an ordinary runnable example. The marker does not make Snoot use Vitest, and the globals of Vitest are not available. The author can write `name="..."` beside the marker to give the example a title.

### Values and errors

- The author writes the expected value after `// =>`, at the end of an expression statement or a single initialized `const`. The expected value is a TypeScript expression in the same scope. Snoot evaluates the subject once, then the expected value once, and compares them. An author who expects the value of a promise must write `await`. Snoot compares primitives with `Object.is`, and compares arrays and plain records by their contents. A maintainer can also turn on comparison of `Option`, `Result` and `Exit` from Effect, and of `Result` from neverthrow. Snoot then uses the project’s own copy of the library. Values from fp-ts need no setting, because its `Option` and `Either` are plain records. Reject unsupported comparisons with a clear message. Never compare pretty-printed strings as a substitute for equality.
- To preserve types, check the original example first. Also check the expectation in scope without letting its type influence inference for the subject. Preserve the original declaration and contextual typing. Report an error in the expected value at the comment text. Snoot also compiles and runs an example that has no assertions.
- With a `// ^? Type` marker under a binding, the author states the type of the binding at the caret. Compare types for identity in the example’s scope. If the author expects `number` and the type becomes `any`, Snoot reports a failure. It also reports a type that has lost an optional property. Two aliases with different names can be the same type. In v1, an author cannot compare a type with the text that the compiler prints for it.
- In `compile_fail`, bind each `// expect-error TSnnnn` to the following statement, including multiline calls. For finer control place `// ^ expect-error TSnnnn` under the offending token. Require at least one expectation and a distinct matching diagnostic for each. Fail on wrong, extra or missing diagnostics, broken imports and suppression directives. See the [matching rules](ARCHITECTURE.md#checking-and-assertions).
- In `should_throw`, mark exactly one final expression, for example `parse("bad") // throws SyntaxError`. If the expression returns a promise that rejects, the author must write `await`. Snoot compares the error with one of the built-in error classes that it supports. The author can also give the message, as in `// throws SyntaxError: Unexpected token...`. If the text ends with `...`, Snoot compares only the part before the dots. Otherwise Snoot compares the whole message. Snoot does not count an error from loading, setup, or teardown, a failure of Snoot’s own code, or a timeout as the expected error. Keep imports outside the marked expression. Snoot cannot tell why the library threw the error.
- Each fence is an independent module. Its author writes every import and declares every name, and can use top-level await. An example cannot use names from an earlier fence, private names from the file around it, or test globals. Snoot does not add an import that the author left out. Snoot checks and runs a line that starts with `# `, but the renderer can hide the line on the page. The renderer must always give the reader a way to see the complete source, without those prefixes. For a real line that starts with `# `, such as a heading inside a template string, write `## `. Snoot removes exactly one `#` from a line that starts with more than one. Do not hide an import that a reader needs.

## TSDoc and publication

Use [Microsoft’s TSDoc conventions](https://tsdoc.org/pages/tags/example/) for the authoring surface. An `@example` block can have a title, prose, several independent TypeScript examples and output fences. Treat TypeScript fences inside it as selected by default. A TypeScript fence elsewhere in a comment, such as under `@remarks`, is not selected. Snoot counts it and shows the count in the report. Support explicitly configured Markdown and MDX guides through the same example model. Leave unrelated prose, shell sessions and output blocks alone. Two mistakes are exceptions, because they can hide an example: Snoot refuses a fence in any language if nobody closed it, or if the opening line of a TypeScript example is inside it and has no closing line there. Never evaluate MDX to discover examples.

Find real source comments with TypeScript, and find their `@example` blocks by the rules of TSDoc. Read the first word of a fence as its language and the rest as Snoot metadata. Preserve the exact range of every retained line, including indentation, JSDoc stars, hidden prefixes and leading blanks. Use a Markdown-aware parser for guides. Report ambiguous or malformed selected examples at their source.

For the public reference, preserve declaration comments and use [API Extractor’s document model](https://api-extractor.com/pages/setup/generating_docs/) to identify exported declarations. Begin with API Documenter’s Markdown output. Track the originating declaration, overload signature and source example through rendering, including re-exports. Use ordinals only for display. Then compare the displayed code against the source after permitted transformations. Report unmatched or ambiguous examples. A declaration file is useful for identifying the public surface, but Snoot reports each diagnostic at its position in the author’s source.

The renderer keeps visible imports and `// =>` results, removes harness code and test directives, emits plain `ts` fences for highlighting, and labels intentionally invalid or throwing examples. Explain the expected diagnostic in prose. Preserve titles, and the reasons for ignored examples. The copy button must copy the full source that Snoot checked, including the setup. In Markdown, include a labeled, expandable full fence when setup is hidden. If a renderer cannot provide both views, show the full version. Label ignored examples as unchecked. `snoot doc` runs nothing, so it must not say that an example ran unless a result from `snoot test` shows that. CI should run checks and tests on the same revision before publishing.

## Shared implementation

In Snoot’s [decision core](ARCHITECTURE.md#decision-core), pure, total functions decide what an example means and whether it passed. The code for parsers, compilers, processes and editors is outside the core. The core uses `Option` and `Result` from the [`effect` package](https://effect.website). Code around the core uses the same package to run processes, enforce timeouts and cancel superseded requests. Snoot never loads the `effect` package inside a user’s example, except the project’s own copy when a maintainer turns on the comparison of Effect values.

Snoot makes one immutable record for each fence that it finds. The CLI, renderer and editor consume the same records.

| Data | Purpose |
| --- | --- |
| Source URI, revision, declaration, title and fence range | Identify the example and discard stale results |
| Original text, mode, assertions and directives | Define the author’s contract |
| Owning tsconfig, package and virtual module path | Resolve types and imports in the intended project |
| Bidirectional span mappings | Translate cursor positions, edits, diagnostics and stack frames |

Give each example a virtual path in the same folder as its document. The path must differ from every real file and every other example. Keep the path stable while editing. Use the owning project’s compiler options, package boundaries, module resolution and project references. Force each example into module scope. Check that the virtual file actually belongs to the intended configured project. If a guide is outside every configured project, the maintainer must say which project it belongs to, and Snoot reports an error until then. If Snoot guessed the project, the result could be different, and nobody would know.

Map original text to checked TypeScript, then compose that map with any execution transform. Account for UTF-16 offsets, negotiated LSP position encoding, CRLF, non-ASCII input and stripped prefixes. Generated helpers have no editable source range. Refuse edits that cannot be mapped safely. Map local definitions back into the comment and leave real external targets intact.

For CI, group examples by project and reuse a checker across the group. Include a separate consumer fixture that imports the built package through its public exports. A source alias can make an example pass even when the published package is missing a declaration or runtime entry point.

## Runtime independence

The core has the code that selects examples, decides whether each one passed, and maps positions to the source. It must not depend on a particular test runner. The first CLI can run on Node while targeting Node, Bun and Deno as separate execution environments.

Snoot checks an example in the project that contains it. It also checks the example in a separate project that imports the built package, under the conditions that the maintainer declares. Then it runs the example against the build for each runtime. Different builds may legitimately implement the same contract. For each build, record the runtime and the import conditions, and test what the example does.

If the source changed and nobody rebuilt the package, an example could pass against old code. A maintainer can therefore configure a build command. Snoot runs the command in a copy of the project, before `snoot test` and before it checks examples against the built package. Snoot never deletes a file in the user’s project. Without a build command, Snoot reports an example that loads built files as unverified, and fails in CI.

Each adapter receives an execution plan with the module, source map, working directory, resolution context and timeout. It starts an isolated process, runs the same assertion helper and reports structured outcomes separately from user stdout and stderr. Begin with a fresh process per runnable example. Do not share a process between examples until we have tested that one example cannot affect another through a module cache, a global, or unfinished work.

An example that uses a TypeScript path alias or a Node-only import can pass the type check and still fail under Deno. Report such a failure for that runtime. Never retry under another runtime without telling the user. Exercise portable examples under every declared runtime in CI. If an example works only on some runtimes, its author must say which, and Snoot lists the example in the coverage report.

`snoot test` runs project code with the permissions of the user who starts it. Process isolation prevents accidental state sharing, but it is not a security sandbox. Never run an example to answer an editor request, to find examples, or to generate documentation. Do not grant extra runtime permissions automatically.

## One TypeScript server in the editor

Use a transparent proxy for clients that can choose their language server command. Configure `snoot lsp` in place of the editor’s ordinary TypeScript server command. If the editor starts both, there are two TypeScript servers, and they do not share one view of the unsaved files.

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
3. For the current document revision, obtain `getCurrentLanguageServerSnapshot()`. Before using it, check that its contents include the latest edit, as the [plan](ARCHITECTURE.md#state-and-lifetime) describes. Derive a snapshot with `base.update`, a `createFileSystemLayer` from `typescript/fs` and virtual paths in `openFiles`. Keep synthetic changes in the derived snapshot. Never add a virtual example to the editor’s own open documents.
4. Preserve ordinary request semantics while translating protocol identifiers where needed. Inside an example, translate the cursor, query the derived project and translate the result back. Start with member completion, semantic diagnostics and go to definition. Resolve aliases and distinguish definitions in the example from definitions in the actual package.
5. Merge diagnostics by URI and revision. Support both push and pull clients without erasing ordinary TypeScript errors. Clear stale diagnostics when a fence disappears. Keep related locations and diagnostic codes. Prevent internal URIs, generated helpers and unmapped edits from reaching the editor.
6. Cancel a request when a newer one replaces it, and drop results that are out of date. Dispose of a snapshot when no running request uses it. Bound caches by project and revision. Invalidate on dependency or configuration changes as well as local edits. Reconnect after server restart. Forward shutdown and terminate child processes cleanly.

The [TypeScript 7.1 snapshot API](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) makes sharing live state possible. The shared state can still cost extra memory and extra work for the checker. Measure cold start, completion latency, resident memory and retained snapshots on a large workspace against unproxied TypeScript. Avoid rebuilding an overlay on every cursor movement.

### Compatibility boundaries

The editor and Snoot use standard LSP. Snoot and the server also use an API session that only TypeScript has. Detect incompatible versions or missing session support, preserve ordinary editing and report that completion, diagnostics and go to definition do not work inside examples. Snoot starts a separate compiler only if the user turns on a setting for one. Keep `snoot check` usable outside the editor.

Clients that allow an executable override should need only configuration. Some editors start the server themselves, or do not ask for completions while the user types in a comment. A thin launcher or grammar extension may be useful there. Test manual and automatic completion separately. In an editor that never sends the request, Snoot cannot offer completions. Markdown and MDX need explicit document routing alongside the editor’s existing language support.

Semantic tokens can improve highlighting where clients request and honor them. Later work includes merging token streams, auto-import edits, rename and references. In particular, when a user renames something outside a comment, Snoot must also find the references inside comments. Do not advertise cross-example refactoring until edits can be validated atomically.

## Evidence and open questions

| Local experiment | What it established |
| --- | --- |
| TypeScript 7.1.2, one native LSP process | We added a virtual module to a derived snapshot. For that module, TypeScript found an unsaved export, returned a completion, reported TS2322, and found a property declaration in the original file. The virtual file was absent from the live project lookup. |
| In-process proxy harness | We sent an ordinary completion request and one inside an example at the same time, and the server returned the unsaved property for both. The harness used known positions. We have not tested a full proxy or a real editor. |
| TypeScript 7.1.2 content mapper | Registration for `.ts` failed with TS18066 because the extension is built in. [Content mappers](https://www.typescriptlang.org/docs/handbook/content-mappers/introduction.html) may let TypeScript read the examples in Markdown guides directly, and we have not tried that. |
| TSDoc 0.17.1, API Extractor 7.61.3 and API Documenter 7.30.25 | The generated page had both of our titled examples. TSDoc returned `ts compile_fail` as one language string. The renderer preserved directives verbatim, so Snoot must interpret and clean them. |
| Node 26.6.0, Bun 1.5.0 and Deno 2.9.10 | Node and Bun ran a deliberately ill-typed example successfully. Deno checked an invalid argument but executed a fence marked `no_run`. Snoot must enforce its own type and execution phases. |

We ran four more experiments later, and [their results](research/README.md) are in a separate file. In one experiment, an example ran in a mirror of a small workspace, outside the source tree, and its imports resolved as they did in a full copy.

The most important unresolved questions are how much state TypeScript reuses for a large derived project, whether imports also resolve correctly in a mirror of a larger project, and which clients can deliver all three core editor features through configuration alone.

## First release criteria

The initial release includes check, test, documentation generation and the editor proxy. `snoot check` includes the inferred-type assertions. In the editor, the release includes diagnostics, completion and go to definition. Leave out a suggestion if Snoot cannot safely make the edit that it needs. A separate server as a fallback is not in this release. See the [milestones](ARCHITECTURE.md#delivery-and-evidence).

1. **Prove the source contract.** A single fixture package contains the two examples above, a hidden setup line, a throwing example, a `no_run` example, and an `ignore` example with its reason. Break the return value, widen the signature and remove the export separately. Verify the exact original positions and that failures occur for the intended reasons.
2. **Prove portability.** Run identical portable fixtures under Node 24, Node 26, Bun 1.5 and Deno 2.9. Include relative imports, duplicate local names across fences, top-level await, timeout, failed import and a side effect that must never occur during checking or rendering.
3. **Check the published page.** Generate the public reference from the fixture package of the first criterion. Compare every published example with the tested source after display transformations. Exercise overloads, re-exports, output fences and multiple titled examples.
4. **Prove editor behavior.** Replay real LSP traffic, and test Neovim, Zed, VS Code, and Helix. Verify unsaved dependency edits, ordinary and embedded completion, diagnostic clearing, navigation, cancellation and restart. Confirm one upstream TypeScript process and measure the cost of overlays before claiming a performance win.

## Prior art

[Knuth’s literate programming](https://cs.stanford.edu/~knuth/lp.html) is a way of writing in which an author keeps the explanation and the code in one place. Snoot does the same for examples. [Rustdoc](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) runs every ordinary example by default, and the author marks each exception on the opening line of the fence. Snoot follows both rules. [Deno](https://docs.deno.com/runtime/test/doc_tests/) runs each example as a separate module, as Snoot does. [Effect doctest](https://unpkg.com/@effect/doctest@4.2.2/README.md) has the `// =>` comment that Snoot uses, while [Effect docgen](https://unpkg.com/@effect/docgen@4.2.2/src/Core.ts) checks examples while it generates documentation. [Literate TS](https://github.com/danvk/literate-ts) and [Twoslash](https://twoslash.netlify.app/refs/notations) both let an author state an inferred type in a comment. We took the `^?` marker from them.
