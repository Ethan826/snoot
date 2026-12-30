# Snoot architecture

This design is proposed for v1. [VISION.md](VISION.md) defines what authors see. This plan describes the boundaries to implement and the observations that would disprove the design. No implementation exists yet.

## One source of truth

```text
TSDoc / Markdown / MDX → example records → checked TypeScript modules
                              │                       │
                         publication              runtime plans
                              │                       │
                        full source             mapped outcomes

editor buffers → same extraction and checks on a derived TS snapshot → LSP results
```

Keep these boundaries inside one package initially. The core accepts facts that other layers have already read or decoded, and returns decisions. It never calls the compiler. File discovery, parsing, process execution, document rendering and protocol transport live outside it. Only the execution adapter runs examples. The CLI owns its compiler session. The proxy borrows the editor server’s session.

An example record contains:

- the origin URI, its revision, and the range where the fence opens
- the declaration and overload it documents, when there is one
- its language, mode, title, and directives
- its raw text, complete TypeScript, and display text, with the ordered segments that map between them

A revision identifies content for checking. A stable virtual sibling path preserves resolution across edits. Reuse a path only after matching the origin unambiguously. Never shadow a real file or write into the source tree.

Parse actual documentation comments, then TSDoc blocks and fences. For guides use a Markdown parser that handles nesting and longer delimiters. Preserve source offsets before stripping comment prefixes. A literal `*/` terminates a TypeScript block comment even inside a sample string. Report a truncated selected fence and suggest escaping the slash in the string or moving the example to a guide. Never absorb adjacent program text.

## Decision core

Snoot separates decisions from technology. A maintainer using Snoot would recognize a decision and could disagree with it: which statement a directive covers, whether a diagnostic was expected, whether an example passed, whether a completion is safe to offer. Decisions are pure, total functions. Compilers, processes, files and LSP are how those decisions reach the world.

### Layers

Each layer may import only what its row allows. A check in the test suite enforces the table.

| Layer | Holds | May import |
| --- | --- | --- |
| `domain` | Example records, fence modes, revisions, spans, source maps, types for assertions and outcomes, refusals, capability interfaces | `domain` |
| `features` | Select examples, bind directives, match diagnostics, plan runs, judge outcomes, project the documentation views, filter completions, merge diagnostics, step the editor session | `domain` |
| `format` | Decode comments, fences, configuration, compiler diagnostics, runner reports and LSP messages into domain facts. Encode run plans, Markdown pages, and LSP replies. | `domain`, value types returned by `features` |
| `runtime` | Compiler sessions, child processes, files, clock, LSP transport | `domain` |
| `program` | Effect services and their Layers. Read facts, call the core, carry out what it returned. | `domain`, `features`, `format`, `runtime` |
| `facade` | Plain-data entry points, one for each command and one for the editor session. No logic. | `features` and `format` through `program`, `domain` types |
| `shell` | The command line and the stdio LSP endpoint. Holds the editor session state. | `facade` |
| `harness` | The helper that runs inside a user's example. It is a separate program. | Nothing |

- Facts in, decisions out. `runtime` reports that a process exited with a code or that a snapshot holds certain text. `features` decides what that means. `program` never compares a fence mode or chooses between two verdicts.
- Outside spellings stay in `format`. LSP method names, process exit codes, runtime flags and compiler status values are decoded there. The fence words are Snoot's own vocabulary, defined once in `domain`. A `TSnnnn` code in a directive is the author's data.
- Errors belong to the layer that knows the cause. Refusals are `domain` types built by `features`. Undecodable input is a `format` error. A failed process or lost connection is declared with its capability in `domain` and raised in `runtime`.
- Editor state is a step function. `step(settings, state, event)` returns a new state and a list of actions, or a refusal. Events include edits, snapshot arrivals, query results, cancellations and upstream restarts. The shell keeps the state and `program` performs the actions. Interleavings become ordinary table tests, with no server and no timers.

A parser is pure only if it runs in process. If reading comments through the TypeScript 7 SDK needs the compiler process, `runtime` makes that call and `format` decodes the reply. Settle this in milestone 1.

### Effect

Use the `effect` package, pinned to an exact 4.x version. The library's name is also the name of one of its types, so this plan writes "the `effect` package" for the library and `Effect` for the type that describes work to run.

- In `domain`, `features` and `format`, use its data types. `Option` is ordinary absence. `Result` is an outcome whose failure the caller must see. Use `Match` for tagged unions, `Schema` to decode in `format`, and the package's array, order and record functions. Do not write our own `Option` or `Result`.
- Never build or run an `Effect` in the core. `domain` and `features` import no `Effect`, `Layer`, `Context`, `Fiber` or `Stream` values. A capability interface in `domain` may name the `Effect` type through a type-only import. `runtime` and `program` define the services and Layers behind it.
- Outside the core, use `Effect` for work. Child processes, timeouts, cancellation, scopes and concurrent requests are why we chose the package. Interruption must kill the child process and wait for its exit. Build one runtime in `program`.
- Never load `effect` inside a user's example. The project under test may depend on another version. The harness has no dependencies.

Composition keeps the types of both failures:

```ts
const bindDirective = (source: Source, marker: Marker) =>
  Result.gen(function* () {
    const statement = yield* Result.fromOption(
      nextStatement(source, marker),
      () => new MissingStatement({ marker }),
    )
    const target = yield* locateTarget(statement, marker)
    return { marker, target }
  })
```

Short-circuit dependent steps only. Evaluate independent examples separately and collect every finding.

### The harness exception

Two judgments have to happen where the example's values live: whether an observed value equals the expected one, and whether a thrown value is an instance of the named class. The harness makes only those comparisons and reports facts: the phase reached, and equal, unequal, unsupported, or the thrown class. `features` turns the report into a verdict. Specify the equality rule in `domain` documentation and test the harness against that table on every runtime.

### Enforcement

- Compile with `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
- Give `domain` and `features` their own tsconfig with `lib: ["es2024"]` and `types: []`. A trial with effect 4.2.2 and TypeScript 7.1.2 rejected `fetch`, `process` and `setTimeout`. It needs `skipLibCheck`, because the package's declarations mention web types. `Date` and `Math.random` stay visible, so ban them separately.
- Check the layer table over imports, type-only imports, re-exports and tests. For `domain` and `features`, allow only a named list of `effect` modules.
- Prove that each check can fail with a fixture that breaks its rule. Imports alone cannot show a decision hidden in `program` or `runtime`, so look for that in review.

Create a directory when its first module lands. The table does not call for empty folders or separate packages.

## Checking and assertions

Use the workspace TypeScript SDK for CLI and editor, initially targeting the tested 7.1 family. Record its exact version. Probe required capabilities at startup. Unsupported checking fails explicitly. Missing editor capabilities leave ordinary editing functional. Pin a compiler for reproducible fixtures and run a second supported version before widening compatibility claims.

1. Group virtual modules by configured project. Check diagnostics on the original complete TypeScript before injecting helpers. Report errors in the project, in parsing, in module resolution, or in generated code separately from the errors an example expects.
2. Parse directives from comment tokens. Ignore marker-shaped strings. Bind a leading error directive to the next statement in the same block, from its first token through its end. Trailing whitespace and comments do not count. Reject a directive with no following statement in its block. Consecutive directives share that target. A caret points to the token under it on the preceding source line in the de-prefixed text. Reject a caret on whitespace, an ambiguous tab alignment or a missing target.
3. For each `compile_fail` block use each diagnostic once. Match its code and start position against token targets first, then statement targets. For a repeated code require the same number of distinct diagnostics. A diagnostic belongs to the smallest selected token or statement containing its start. Do not count related-information notes. Reject each of these on its own: a syntax error, a missing export, an unresolved module, a suppression comment, and a directive with no target. Two calls in one statement can still produce the same error. Use token targets to distinguish them. A missing export stays a rejected failure even when the author expects TS2305, so v1 cannot document that a name is private. Never execute negative blocks.
4. Test each `^?` expectation with a generated type-only probe, judged by ordinary diagnostics. The probe avoids the type-query API. Compare by identity, because mutual assignability is too weak. The conditional type `(<T>() => T extends A ? 1 : 2)` tests identity. In a TypeScript 7.1.2 trial, assignability accepted a dropped optional property, a nested `any`, a top-level `any` and a changed `readonly`. Identity rejected all four, ignored union order and told `42` from `number`. Identity also rejects `{ a: 1 } & { b: 2 }` against `{ a: 1; b: 2 }`, so the author must write the type in its inferred form. Report both types on failure. Reject ambiguous bindings and invalid expected types. Prove that adding the probe does not change the type of the original binding.
5. Validate value expectations in a separate pass. Never pass the expected value as contextual input to the original expression. Instrument once for runtime. Preserve evaluation order, the scope of each binding, and top-level await. Reject an unsupported transform at its original range.
6. For `should_throw`, keep imports and setup outside a narrow catch around the final marked expression. Match the named built-in constructor with `instanceof`, inside the process that runs the example. Start with `Error`, `TypeError`, `RangeError`, and `SyntaxError`. Validate outside the catch. Reject direct dynamic import in the marked expression. A library can itself throw a matching error for another reason. No claim of causal attribution is possible.

## Execution and publication

Use isolated consumer fixtures for the built-package matrix. Install the packed fixture into a clean consumer with no source aliases. Check each supported TypeScript condition set, then run against real runtime resolution. Capture compiler version, selected declaration path, export conditions, runtime version and actual target evidence where observable. A fixture with distinct branch markers must detect an incorrect implementation even if every process exits successfully. Report unobserved paths as unknown.

The first runtime experiment should materialize a private mirror preserving relative paths, package boundaries and module kind. Exercise a package self-import and a relative sibling on each runtime. Compare results with running the equivalent authored module in a disposable copy. Resolve how to handle dependencies, symlinks and native TypeScript stripping in that spike. Reject unsupported syntax or layouts explicitly. A fallback to different resolution cannot count as passing. Do not claim portability for a target before this comparison passes.

An example that imports its own package by name usually resolves to built output. If the source changed and nobody rebuilt, that example runs old code and passes. Snoot needs a configured build command, run before `test` and before consumer checks. Record a digest of the build inputs with the output it produced. Without a build command, report self-imports that resolve to built files as unverified, and fail in CI.

Each adapter receives an immutable plan with revision, source, assertions, module identity, timeout and maps. Use a separate control channel for harness outcomes. User output cannot forge a pass. Success requires both a valid terminal outcome and successful process exit. Distinguish loading, setup, expression, assertion, teardown and timeout. Never execute untrusted workspace examples from the editor.

Generate the API model with declaration comments intact. Link a public item to its original declaration and normalized overload signature, retaining its source example identity through rendering. Re-exports may share a source. Reordering overloads must not swap examples. Fail on ambiguous matches. Standard [TSDoc inheritance](https://tsdoc.org/pages/tags/inheritdoc/) excludes `@example`. Verify renderer behavior with an explicit fixture.

The full copy is the original checked example after removing documentation and hiding prefixes. Preserve directive comments there. Only the short view may omit setup or replace directives with labels. Compare both views to deterministic projections of the same record. Extract the full copy again and check it in its declared consumer context. A relative example must identify its required location. `snoot test` writes a result file keyed by revision, build digest, runtime and TypeScript version. `snoot doc` states that an example ran only when a matching file says so. A publication check never certifies a runtime result from another revision.

## Language server contract

Run a single upstream TypeScript LSP process by default. Record its SDK version and attach using the API session described in VISION.md. Keep TypeScript-specific calls behind one adapter. The local 7.1.2 probes established connection and basic queries only. They did not establish ordering across transports, latency or compatibility with future releases.

### State and lifetime

- Track a server generation and project revision in addition to document versions. Conservatively advance the revision for every observed edit, configuration, dependency or project change that could affect the example. Invalidate all projects when ownership is uncertain.
- Forward changes before requesting a snapshot. The LSP stream and API pipe are independent. Comparing buffer text cannot detect a changed tsconfig or a dependency changed on disk. The proposed fence is to forward the change, send a cheap ordinary request, await its reply, then take the snapshot. This assumes the server handles LSP messages in order, which nobody has tested. Test it before milestone 4. Edit an unsaved dependency, take a snapshot at once, and repeat about 1,000 times. Compare runs that use the fence with runs that do not, under injected delay. Repeat for a tsconfig refresh and a change on disk. If freshness cannot be established, withhold the result and report the limitation. Demonstrating this ordering is a release gate.
- Bind each query to a revision. Superseded requests receive a valid cancellation or content-modified response when applicable. Resolve every request exactly once. Discard stale diagnostics, schedule fresh work and invalidate handles on restart.
- Start with one active and one retiring snapshot pair per project, at most four live pairs per proxy. A pair comprises a base and its overlay. Coalesce pending work by latest revision. Do not create another pair at capacity. Release after the last reader and cancel superseded queries. Bound the wait and return a retryable failure for blocked example queries. Ordinary traffic must continue.
- Stress with 100 edits during a delayed completion. Assert the pair bounds, no stale published result, eventual latest completion and zero retained pairs after shutdown. Counts alone cannot bound memory. Compare peak and settled resident memory, p95 latency and cold startup against bare TypeScript using the same workspace and edit trace.

### Protocol and edits

Maintain separate request tables for each direction, including internal requests. Route cancellation to the corresponding translated ID. Preserve unknown messages. Keep stdout exclusively for LSP. Negotiate only supported capabilities and honor the client’s position encoding.

For merged pull diagnostics the proxy owns the client-facing result IDs. Track upstream IDs separately. Return unchanged only if both upstream and example results match the client’s previous result. If the upstream cache is missing, request a full report. For push, retain each producer’s latest compatible results and clear removed examples without erasing ordinary diagnostics. Advertise pull diagnostics only when both the client and the upstream support them, and otherwise use push. Test both modes with simulated peers before claiming support in an editor.

A `completionItem/resolve` request has no document URI. Wrap each item's `data` with its origin and session generation, and unwrap it before forwarding an ordinary item upstream.

Translate source positions, ranges and inserted text separately. Compose maps through execution transforms. Map local definitions into the example and external definitions to real source. Validate multiline text against JSDoc prefixes, indentation, hidden lines, CRLF and Unicode. Check every edit, including deferred completion resolution. In v1 offer only completions known to work without an unmapped or additional edit. Suppress unsafe items entirely, including any that insert more than one line. Never silently drop a required import. Test manual completion even where automatic triggers are suppressed.

If attachment fails, preserve ordinary LSP and expose degraded status. A future separate compiler requires explicit configuration. Compare with a watch CLI and a comment-only sidecar using the same scenarios. A sidecar can receive unsaved text too. Measure consistency, resource cost and protocol surface before considering a switch.

## Delivery and evidence

Each row names a milestone and a test that must be able to fail. All five milestones are required for v1. Give each its own task and review. Run the snapshot freshness and private mirror experiments first, because either one can change the design.

| Milestone | Acceptance evidence | Deliberate failure |
| --- | --- | --- |
| 1. Discovery and check | The CLI checks the public example and its inferred types. Locations are exact. Its report tells zero selected examples from all ignored. | Widen the return to `any`, drop an optional property, move TS2345 to a neighboring statement, add a surplus error, put two errors of one code in one statement, add `@ts-expect-error`, or cut a fence with `*/`. Remove the package export and confirm that the message identifies the missing export. |
| 2. Runtime | The same portable examples pass on all three runtimes, with independent consumer checks | Select a wrong conditional build, change source without rebuilding, move a relative import, throw the expected class during setup, use an import that fails only under Deno, forge stdout, hang, or leave a child process running |
| 3. Docs | Recheck full copies, match overloads and render hidden setup accessibly | Swap overloads, drop a required hidden import, publish a stale revision, or cause a side effect during `check` or `doc` |
| 4. Editor | All three editor features work in two configurable clients with one upstream server | Interleave edits under a controlled upstream delay, edit only a dependency, refresh a tsconfig, collide bidirectional request IDs, remove a fence during pull, offer a completion with an extra edit, or restart upstream |
| 5. Release | Repeatable matrix with exact SDK and runtime versions, resource measurements and declared limitations | Mix revisions, omit an advertised runtime, run an unsupported TypeScript version, or substitute a different compiler silently |

Add generated tests for round trips over retained text and for safe rejection of unmappable edits. Include tabs, blank lines, CRLF, longer Markdown fences, and characters with combining marks. Test astral characters under both UTF-8 and UTF-16 positions. Every regression gets a minimized fixture. Defer these until measured demand justifies them: auto-import, rename, references, custom themes, process pools, and a separate fallback server.

Some acceptance runs need more than an agent's sandbox: npm access, the three runtimes, two real editors and a large workspace. Name who runs each before its task opens.
