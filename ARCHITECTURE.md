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
| `format` | Decode comments, fences, configuration, compiler diagnostics, runner reports and LSP messages into domain facts. Encode run plans, Markdown pages, and LSP replies. | `domain`, types from `features` |
| `runtime` | Compiler sessions, child processes, files, clock, LSP transport | `domain` |
| `program` | Effect services and their Layers. Read facts, call the core, carry out what it returned. | `domain`, `features`, `format`, `runtime` |
| `facade` | Plain-data entry points, one for each command and one for the editor session. No logic. | `program`, types from `domain` |
| `shell` | The command line and the stdio LSP endpoint. Holds the editor session state. | `facade` |
| `harness` | The helper that runs inside a user's example. It is a separate program. | Nothing |

- Facts in, decisions out. `runtime` reports that a process exited with a code or that a snapshot holds certain text. `features` decides what that means. `program` never compares a fence mode or chooses between two verdicts.
- Outside spellings stay in `format`. LSP method names, process exit codes, runtime flags and compiler status values are decoded there. The fence words are Snoot's own vocabulary, defined once in `domain`. A `TSnnnn` code in a directive is the author's data.
- Errors belong to the layer that knows the cause. Refusals are `domain` types built by `features`. Undecodable input is a `format` error. A failed process or lost connection is declared with its capability in `domain` and raised in `runtime`.
- Editor state is a step function. `step(settings, state, event)` returns a new state and a list of actions, or a refusal. Events include edits, snapshot arrivals, query results, cancellations and upstream restarts. The shell keeps the state and `program` performs the actions. Interleavings become ordinary table tests, with no server and no timers.

These jobs cross layers, so the split is fixed here:

| Job | `features` decides | `format` translates | `runtime` observes |
| --- | --- | --- | --- |
| Find examples | Which files count, and which project owns each fence. What a path collision means. | Comments and their fences. Project files. | File names and contents |
| Probe a type | Which binding and which expectation | The probe's TypeScript, and the diagnostics that come back | The compiler's reply |
| Trust a snapshot | Whether the evidence is enough | The compiler's options and texts | What the snapshot holds |
| Trust a build | Whether the outputs belong to this run | The build settings | Hashes of inputs and outputs |
| Judge a run | Whether it passed | The runner's report | Exit status and the control channel |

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

The harness compares primitives with `Object.is`, and walks arrays and plain records. Some library values are class instances, which it would refuse. For those, a project turns on a view. A view turns a value into a tag and its contents, such as `Some` and the value inside, and the harness then compares the contents by its ordinary rule. The generated entry module imports the project's own copy of the library and passes its views to the harness, so the harness still imports nothing.

- Effect: `Option`, `Result` and `Exit`. Compare a failed `Exit` only when its cause is one typed failure. Do not use `Equal.equals`, which treats `0` and `-0` as equal and would make one example follow two rules.
- neverthrow: `Ok` and `Err`. A `ResultAsync` needs an explicit `await`.
- fp-ts: `Option` and `Either` are plain records and need no view.

### Enforcement

- Compile with `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
- Give `domain` and `features` their own tsconfig with `lib: ["es2024"]` and `types: []`. A trial with effect 4.2.2 and TypeScript 7.1.2 rejected `fetch`, `process` and `setTimeout`. It needs `skipLibCheck`, because the package's declarations mention web types. `Date` and `Math.random` stay visible, so ban them separately.
- Check the layer table over imports, type-only imports, re-exports and tests. For `domain` and `features`, allow only a named list of `effect` modules.
- Prove that each check can fail with a fixture that breaks its rule. Imports alone cannot show a decision hidden in `program` or `runtime`, so look for that in review.

Create a directory when its first module lands. The table does not call for empty folders or separate packages.

## Checking and assertions

Use the workspace's own TypeScript. The command line supports 6.0.x and 7.1.x, and the editor proxy supports 7.1.x only. The two versions have different APIs, so `runtime` has one compiler adapter for each. Both return the same facts, and `features` does not know which one ran. The identity probe described below gave the same answers under 6.0.3 and 7.1.2. No other part of the 6.0.x adapter has been tried. Run every checking fixture on both versions. If a diagnostic has a different code in each version, report that instead of accepting either. Record its exact version. Probe required capabilities at startup. Unsupported checking fails explicitly. Missing editor capabilities leave ordinary editing functional. Pin a compiler for reproducible fixtures and run a second supported version before widening compatibility claims.

1. Group virtual modules by configured project. Check diagnostics on the original complete TypeScript before injecting helpers. Report errors in the project, in parsing, in module resolution, or in generated code separately from the errors an example expects.
2. Parse directives from comment tokens. Ignore marker-shaped strings. Bind a leading error directive to the next statement in the same block, from its first token through its end. Trailing whitespace and comments do not count. Reject a directive with no following statement in its block. Consecutive directives share that target. A caret points to the token under it on the preceding source line in the de-prefixed text. Reject a caret on whitespace, an ambiguous tab alignment or a missing target.
3. Reject a `compile_fail` block that has no directive. In the others, use each diagnostic once. Match its code and start position against token targets first, then statement targets. For a repeated code require the same number of distinct diagnostics. A diagnostic belongs to the smallest selected token or statement containing its start. Do not count related-information notes. Reject each of these on its own: a syntax error, a missing export, an unresolved module, a suppression comment, and a directive with no target. Two calls in one statement can still produce the same error. Use token targets to distinguish them. A missing export stays a rejected failure even when the author expects TS2305, so v1 cannot document that a name is private. Never execute negative blocks.
4. Test each `^?` expectation with a generated type-only probe, judged by ordinary diagnostics. The probe avoids the type-query API. The caret observes the binding's declared type. Put the probe inside a function declaration, in the same block as the binding. A bare `typeof` beside the binding is wrong, because it sees the narrowed type: after `const c: string | number = 1` it gives `number`. A trial of the function form on both TypeScript versions gave the declared type for an annotated union, a tuple, a literal, and a local alias inside a generic function. Still to test: private class members and a binding that is used later. Compare by identity, because mutual assignability is too weak. The conditional type `(<T>() => T extends A ? 1 : 2)` tests identity. In a TypeScript 7.1.2 trial, assignability accepted a dropped optional property, a nested `any`, a top-level `any` and a changed `readonly`. Identity rejected all four, ignored union order and told `42` from `number`. Identity also rejects `{ a: 1 } & { b: 2 }` against `{ a: 1; b: 2 }`, so the author must write the type in its inferred form. Report both types on failure. Reject ambiguous bindings and invalid expected types. Prove that adding the probe does not change the type of the original binding.
5. Validate value expectations in a separate overlay, at the place where the author wrote them. Diagnostics for the author's own code come only from the untouched program, so an expectation that narrows a variable cannot change them. At run time, leave a `const` declaration as written and add the comparison after it. For an expression statement, capture its value in place. Test an annotated tuple, a later use of the binding, and a trace that shows one evaluation of the subject and then one of the expectation, with top-level `await`. Never pass the expected value as contextual input to the original expression. Instrument once for runtime. Preserve evaluation order, the scope of each binding, and top-level await. Reject an unsupported transform at its original range.
6. For `should_throw`, keep imports and setup outside a narrow catch around the final marked expression. Match the named built-in constructor with `instanceof`, inside the process that runs the example. The harness saves these constructors before user code loads, so a local class called `TypeError` does not count. Start with `Error`, `TypeError`, `RangeError`, and `SyntaxError`. When the author gives a message, compare it with the error's `message`, exactly or up to a trailing `...`. Validate outside the catch. Reject `import()` anywhere in the marked expression, including inside a nested call. A library can itself throw a matching error for another reason. No claim of causal attribution is possible.

## Execution and publication

Use isolated consumer fixtures for the built-package matrix. Install the packed fixture into a clean consumer with no source aliases. Check each supported TypeScript condition set, then run against real runtime resolution. Capture compiler version, selected declaration path, export conditions, runtime version and actual target evidence where observable. A fixture with distinct branch markers must detect an incorrect implementation even if every process exits successfully. Report unobserved paths as unknown.

The first runtime experiment should materialize a private mirror preserving relative paths, package boundaries and module kind. Exercise a package self-import and a relative sibling on each runtime. Compare results with running the equivalent authored module in a disposable copy. Resolve how to handle dependencies, symlinks and native TypeScript stripping in that spike. Reject unsupported syntax or layouts explicitly. A fallback to different resolution cannot count as passing. A first trial passed on Node 26, Bun 1.5, and Deno 2.9: a mirror made of links resolved the package itself, a relative file, a `#` import, a workspace package, and an installed package as the authored module did. Paths differ, because Node and Bun report the original file and Deno reports the mirror. Do not claim portability for a target before the full comparison passes.

An example that imports its own package by name usually resolves to built output. If the source changed and nobody rebuilt, that example runs old code and passes. A project can configure a build command, which Snoot runs before `test` and before consumer checks. Hashing the inputs is not enough. A build can exit with zero and leave an old file in place, for example when a generator reads a file that nobody listed. So Snoot removes the configured output folders, or builds into a fresh copy, and accepts only the files that this build wrote. It hashes the inputs before and after, and rejects the run if they changed. Output from a linked workspace package or a project reference needs its own configured build. Otherwise report it as unverified. Without a build command, report self-imports that resolve to built files as unverified, and fail in CI.

Each adapter receives an immutable plan with revision, source, assertions, module identity, timeout and maps. Use a separate control channel for harness outcomes. Printed output cannot forge a pass. Success requires a successful exit and exactly one valid final report. A missing, repeated, or malformed report is a failure, even when the exit code is zero. The harness saves every built-in it uses before user code loads. Each adapter starts the example in its own process group, and ends whatever remains in that group. A child that leaves the group can survive, and the documentation must say so. The example has the runner's own permissions, so none of this protects against code that sets out to deceive Snoot. Distinguish loading, setup, expression, assertion, teardown and timeout. Never execute untrusted workspace examples from the editor.

Generate the API model with declaration comments intact. Link a public item to its original declaration and normalized overload signature, retaining its source example identity through rendering. Re-exports may share a source. Reordering overloads must not swap examples. Fail on ambiguous matches. Standard [TSDoc inheritance](https://tsdoc.org/pages/tags/inheritdoc/) excludes `@example`. Verify renderer behavior with an explicit fixture.

The full copy is the original checked example after removing documentation and hiding prefixes. Preserve directive comments there. Only the short view may omit setup or replace directives with labels. Compare both views to deterministic projections of the same record. Extract the full copy again and check it in its declared consumer context. A relative example must identify its required location. `snoot test` writes a result for each example. Its key has the example's identity (file, declaration, overload, and position), its exact source, the resolved files it ran with, the runtime, and the TypeScript version. Source text alone is not enough, because two packages can have the same example and import different code. The rendered page keeps each example's identity and mode, since the visible fence is a plain `ts`. `snoot doc` states that an example ran only when a matching file says so. A publication check never certifies a runtime result from another revision.

## Language server contract

Run a single upstream TypeScript LSP process by default. Record its SDK version and attach using the API session described in VISION.md. Keep TypeScript-specific calls behind one adapter. The local 7.1.2 probes established connection and basic queries only. They did not establish ordering across transports, latency or compatibility with future releases.

### State and lifetime

- Track a server generation and project revision in addition to document versions. Conservatively advance the revision for every observed edit, configuration, dependency or project change that could affect the example. Invalidate all projects when ownership is uncertain.
- Forward changes before requesting a snapshot. The LSP stream and API pipe are independent. In TypeScript 7.1.2 an edit does not reach the snapshot until an ordinary request makes the server update that project. So after the latest edit, send a cheap request for a file in the same project, await the reply, then take the snapshot. Do not rely on a request for another project, or on one sent before the latest edit. In [an experiment](research/README.md), almost every snapshot taken that way was stale. The reply still does not prove freshness, so look for evidence in the snapshot itself. The 7.1.2 API has calls that return a program's source files and its compiler options. For every file that changed since the last accepted snapshot, compare the snapshot's text with the editor's buffer or the disk. After a tsconfig change, compare the options with the parsed file. For an added file, look for it in the program's list of files. Withhold the result until they agree. In 1,700 trials this evidence always agreed with the checker's real answer. Removed files are untested.

  Repeat the experiment for each new TypeScript version, with a completion whose answer changes when an unsaved dependency changes. The test needs a control that uses a snapshot known to be stale, and the guard must refuse it. Then repeat for a tsconfig change and a change on disk. Timing alone cannot settle this, since a thousand lucky runs can miss a rare order of events. If freshness cannot be established, withhold the result and report the limitation. Demonstrating this ordering is a release gate.
- Give every request, snapshot pair, and upstream process a generation number, and ignore a reply from an older generation. A restarted server can reuse request IDs. While the client is connected, the step function alone sends the final reply to a request. Canceling a request and releasing its snapshot are separate events, because a reader can still hold the snapshot after the cancellation. Replay this sequence in a test: four live pairs, a cancellation on a retiring pair, two queued revisions, a restart, then the old reply and the old release. Bind each query to a revision. Superseded requests receive a valid cancellation or content-modified response when applicable. Resolve every request exactly once. Discard stale diagnostics, schedule fresh work and invalidate handles on restart.
- Start with one active and one retiring snapshot pair per project, at most four live pairs per proxy. A pair comprises a base and its overlay. Coalesce pending work by latest revision. Do not create another pair at capacity. Release after the last reader and cancel superseded queries. Bound the wait and return a retryable failure for blocked example queries. Ordinary traffic must continue.
- Stress with 100 edits during a delayed completion. Assert the pair bounds, no stale published result, eventual latest completion and zero retained pairs after shutdown. Counts alone cannot bound memory. Compare these with bare TypeScript, on the same workspace and edits: peak memory, settled memory, p95 latency, and cold startup.

### Protocol and edits

Maintain separate request tables for each direction, including internal requests. Route cancellation to the corresponding translated ID. Preserve unknown messages. Keep stdout exclusively for LSP. Negotiate only supported capabilities and honor the client’s position encoding.

For merged pull diagnostics the proxy owns the client-facing result IDs. Track upstream IDs separately. Return unchanged only if both upstream and example results match the client’s previous result. If the upstream cache is missing, request a full report. For push, retain each producer’s latest compatible results and clear removed examples without erasing ordinary diagnostics. Advertise pull diagnostics only when both the client and the upstream support them, and otherwise use push. Test both modes with simulated peers before claiming support in an editor.

A `completionItem/resolve` request has no document URI. Wrap each item's `data` with its origin and session generation, and unwrap it before forwarding an ordinary item upstream.

Translate source positions, ranges and inserted text separately. Compose maps through execution transforms. Map local definitions into the example and external definitions to real source. Validate multiline text against JSDoc prefixes, indentation, hidden lines, CRLF and Unicode. Check every edit, including deferred completion resolution. In v1 offer only completions known to work without an unmapped or additional edit. Suppress unsafe items entirely, including any that insert more than one line. Never silently drop a required import. Test manual completion even where automatic triggers are suppressed.

If attachment fails, preserve ordinary LSP and expose degraded status. A future separate compiler requires explicit configuration. Compare with a watch CLI and a comment-only sidecar using the same scenarios. A sidecar can receive unsaved text too. Measure consistency, resource cost and protocol surface before considering a switch.

## Delivery and evidence

Each row names a milestone and a test that must be able to fail. All five milestones are required for v1. Give each its own task and review. Run three experiments first, because each can change the design: snapshot freshness, the private mirror, and one small path from end to end. The third runs one rewritten assertion, changes a file that a generator reads, and checks which published copy may say that it ran. For a release, compare the recorded runs with the declared matrix, so that a skipped runtime fails.

| Milestone | Acceptance evidence | Deliberate failure |
| --- | --- | --- |
| 1. Discovery and check | The CLI checks the public example and its inferred types, on TypeScript 6.0.x and 7.1.x. Locations are exact. Its report tells zero selected examples from all ignored, and counts the fences it did not select. | Widen the return to `any`, drop an optional property, move TS2345 to a neighboring statement, add a surplus error, put two errors of one code in one statement, add `@ts-expect-error`, or cut a fence with `*/`. Remove the package export and confirm that the message identifies the missing export. |
| 2. Runtime | The same portable examples pass on all three runtimes, with independent consumer checks. Effect and neverthrow values compare through the project's own copy. | Select a wrong conditional build, change source without rebuilding, move a relative import, throw the expected class during setup, use an import that fails only under Deno, forge stdout, hang, or leave a child process running |
| 3. Docs | Recheck full copies, match overloads and render hidden setup accessibly | Swap overloads, drop a required hidden import, publish a stale revision, or cause a side effect during `check` or `doc` |
| 4. Editor | All three editor features work in Neovim, Zed, VS Code, and Helix, each with one upstream server | Interleave edits under a controlled upstream delay, edit only a dependency, refresh a tsconfig, collide bidirectional request IDs, remove a fence during pull, offer a completion with an extra edit, or restart upstream |
| 5. Release | Repeatable matrix with exact SDK and runtime versions, resource measurements and declared limitations | Mix revisions, omit an advertised runtime, run an unsupported TypeScript version, or substitute a different compiler silently |

Add generated tests for round trips over retained text and for safe rejection of unmappable edits. Include tabs, blank lines, CRLF, longer Markdown fences, and characters with combining marks. Test astral characters under both UTF-8 and UTF-16 positions. Every regression gets a minimized fixture. Defer these until measured demand justifies them: auto-import, rename, references, custom themes, process pools, and a separate fallback server.

The first item after v1 is setup in a separate file, matched to an example by its title.

Some acceptance runs need more than an agent's sandbox: npm access, the three runtimes, four real editors and a large workspace. Name who runs each before its task opens.
