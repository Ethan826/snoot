# Snoot architecture

This is our proposal for v1. Ethan Kent, the owner of Snoot, has approved the scope and the decisions in [REVIEW.md](REVIEW.md). [VISION.md](VISION.md) defines what authors see. This plan describes the boundaries to implement and the observations that would disprove the design. So far, only the code that finds the fences in a Markdown page exists.

## From source to results

```text
TSDoc / Markdown / MDX → example records → checked TypeScript modules
                              │                       │
                         publication              runtime plans
                              │                       │
                        full source             mapped outcomes

editor buffers → same extraction and checks on a derived TS snapshot → LSP results
```

Keep all of this code inside one package initially. The core accepts facts that other layers have already read or decoded, and returns decisions. It never calls the compiler. The code that finds files, parses text, runs processes, writes pages, and sends messages to an editor is outside the core. Only the execution adapter runs examples. The CLI starts and closes its own compiler session. The proxy uses the session of the editor's TypeScript server.

An example record contains:

- the origin URI, its revision, and the range where the fence opens
- the declaration and overload that the example documents, when there is one
- its language, mode, title, and directives
- its raw text, complete TypeScript, and display text, with the ordered segments that map between them

A revision identifies content for checking. Give the example the same virtual path after each edit, beside its document, so that its imports resolve in the same way. Reuse a path only after matching the origin unambiguously. Never shadow a real file or write into the source tree.

Find the documentation comments with TypeScript, then their `@example` blocks, then the fences. Read the fences of comments and guides with micromark, which follows CommonMark and gives the position of every line. We checked the positions in [a trial](research/README.md). Find the tags with `@microsoft/tsdoc`, so that Snoot sees a tag exactly where TSDoc sees one. Do not read the fences with it, because it cannot read a fence of four backticks. If a line looks like the start of a TypeScript fence and micromark does not find a fence there, report the line as an error. Preserve source offsets before stripping comment prefixes. A literal `*/` terminates a TypeScript block comment even inside a sample string. Report a truncated selected fence and suggest escaping the slash in the string or moving the example to a guide. Never treat the program text after the comment as part of the example.

## Decision core

Snoot separates decisions from technology. A maintainer using Snoot would recognize a decision and could disagree with it: which statement a directive covers, whether a diagnostic was expected, whether an example passed, whether a completion is safe to offer. Decisions are pure, total functions. Other layers run the compiler and the processes, read the files, and talk to the editor.

### Layers

The last column lists the layers that each layer may import. A lint rule checks source and test files against the table. A second rule limits packages: `domain`, `features` and `format` may import only the data modules of `effect`, `format` may also import each parser that the owner has approved, and `harness` may import no package. The first approved parser is micromark.

| Layer | Contains | May import |
| --- | --- | --- |
| `domain` | Example records, fence modes, revisions, spans, source maps, types for assertions and outcomes, refusals, capability interfaces | `domain` |
| `features` | Select examples, bind directives, match diagnostics, plan runs, judge outcomes, project the documentation views, filter completions, merge diagnostics, step the editor session | `domain` |
| `format` | Decode comments, fences, configuration, compiler diagnostics, runner reports and LSP messages into domain facts. Encode run plans, Markdown pages, and LSP replies. | `domain`, types from `features` |
| `runtime` | Compiler sessions, child processes, files, clock, LSP transport | `domain` |
| `program` | Effect services and their Layers. Read facts, call the core, carry out what it returned. | `domain`, `features`, `format`, `runtime` |
| `facade` | Plain-data entry points, one for each command and one for the editor session. No logic. | `program`, types from `domain` |
| `shell` | The command line and the stdio LSP endpoint. Keeps the state of the editor session. | `facade` |
| `harness` | The helper that runs inside a user's example. Snoot builds this helper as a separate program. | Nothing |

- The functions in `runtime` report facts, such as the exit code of a process or the text in a snapshot. The functions in `features` decide what each fact means. `program` never compares a fence mode or chooses between two verdicts.
- Only `format` contains words and numbers that other programs define, such as LSP method names, exit codes, runtime flags, and compiler status values. The fence words are Snoot's own vocabulary, defined once in `domain`. A `TSnnnn` code in a directive is the author's data.
- Define each error in the layer whose code detects the problem. Refusals are `domain` types built by `features`. Undecodable input is a `format` error. For a failed process or a lost connection, declare the error in `domain`, beside the capability that can fail, and raise it in `runtime`.
- Editor state is a step function. `step(settings, state, event)` returns a new state and a list of actions, or a refusal. Events include edits, snapshot arrivals, query results, cancellations and upstream restarts. The shell keeps the state and `program` performs the actions. We can then test any order of events with a table, without a server or a timer.

Some jobs need code in several layers. The table shows which layer does each part:

| Job | Decided in `features` | Translated in `format` | Observed in `runtime` |
| --- | --- | --- | --- |
| Find examples | Which files count, and under which project Snoot checks each fence. What a path collision means. | Comments and their fences. Project files. | File names and contents |
| Probe a type | Which binding and which expectation | The probe's TypeScript, and the diagnostics that come back | The compiler's reply |
| Trust a snapshot | Whether the evidence is enough | The compiler's options and texts | The contents of the snapshot |
| Trust a build | Whether this run wrote the outputs | The build settings | Hashes of inputs and outputs |
| Judge a run | Whether it passed | The runner's report | Exit status and the control channel |

A parser is pure only if it runs in process. If the TypeScript 7 SDK needs the compiler process to read comments, `runtime` calls the SDK and `format` decodes the reply. Find out in milestone 1 whether reading comments needs that process.

### Effect

Use the `effect` package, pinned to an exact 4.x version. The library's name is also the name of one of its types, so in this plan "the `effect` package" means the library, and `Effect` means the type that describes work to run.

- In `domain`, `features` and `format`, use the data types of the package. `Option` is ordinary absence. `Result` is an outcome with a failure that the caller must handle. Use `Match` for tagged unions, `Schema` to decode in `format`, and the package's array, order and record functions. Do not write our own `Option` or `Result`.
- Never build or run an `Effect` in the core. `domain` and `features` import no `Effect`, `Layer`, `Context`, `Fiber` or `Stream` values. A capability interface in `domain` may name the `Effect` type through a type-only import. `runtime` and `program` define the services and Layers that implement the interface.
- Outside the core, use `Effect` for work. Child processes, timeouts, cancellation, scopes and concurrent requests are why we chose the package. When Snoot interrupts a run, it must kill the child process and wait until that process has ended. Build one runtime in `program`.
- Never load Snoot's copy of `effect` inside a user's example. The user's project may depend on another version. Load the project's own copy only when a maintainer turns on the view for Effect values, described below. The harness has no dependencies.

In this example, the marker may have no statement after it, or the statement may have no target. The type of the result includes both failures:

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

Some comparisons need the values of the example, so the harness has to compare those values inside the example's process. It compares an observed value with the expected one, and checks whether a thrown value is an instance of the named class. It decides nothing else, and reports these facts: the phase reached, and equal, unequal, unsupported, or the thrown class. A function in `features` then decides whether the example passed. Write the equality rule as a table in the documentation of `domain`, and test each row of the table on every runtime.

The harness compares primitives with `Object.is`, and walks arrays and plain records. Some libraries make their values as class instances, and the harness reports a class instance as unsupported. For those libraries, a maintainer turns on a view. A view turns a value into a tag and its contents, such as `Some` and the value inside, and the harness then compares the contents by its ordinary rule. The generated entry module imports the project's own copy of the library and passes the views for that library to the harness, so the harness still imports nothing.

- Effect: `Option`, `Result` and `Exit`. Compare a failed `Exit` only when its cause is one typed failure. Do not use `Equal.equals`, which treats `0` and `-0` as equal. The harness would then use two different rules in one example.
- neverthrow: `Ok` and `Err`. A `ResultAsync` needs an explicit `await`.
- fp-ts: `Option` and `Either` are plain records and need no view.

### Enforcement

- Compile with `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
- Give `domain` and `features` their own tsconfig with `lib: ["es2024"]` and `types: []`. We tried this with effect 4.2.2, and TypeScript 7.1.2 rejected `fetch`, `process` and `setTimeout`. This tsconfig needs `skipLibCheck`, because the type declarations of `effect` use web types. `Date` and `Math.random` stay visible, so ban them separately.
- Check the layer table over imports, type-only imports, re-exports and tests. For `domain`, `features` and `format`, allow only a named list of `effect` modules.
- Prove that each check can fail with a fixture that breaks its rule. The checks read only imports, so they cannot find a decision that someone put in `program` or `runtime`. The reviewer of each change has to look for one.

Create the folder of a layer when you add its first module.

## Checking and assertions

Use the workspace's own TypeScript. The command line supports 6.0.x and 7.1.x, and the editor proxy supports 7.1.x only. The two versions have different APIs, so `runtime` has one compiler adapter for each. Both return the same facts, and those facts do not include which adapter ran. The identity probe described below gave the same answers under 6.0.3 and 7.1.2. We have not tried any other part of the 6.0.x adapter. Run every checking fixture on both versions. If the two versions give different codes for the same error, report the difference. Do not accept either code.

Record the exact TypeScript version in each report. At startup, find out whether TypeScript has the calls that Snoot needs. If a call for checking is missing, stop with an error. If only a call for the editor is missing, keep forwarding ordinary requests, so that editing still works.

Pin the exact compiler versions that the fixtures use. Before we say that Snoot supports another version, run every fixture on it.

1. Group virtual modules by configured project. Check diagnostics on the original complete TypeScript before injecting helpers. Report errors in the project, in parsing, in module resolution, or in generated code separately from the errors an example expects.
2. Parse directives from comment tokens. Ignore marker-shaped strings. Bind a leading error directive to the next statement in the same block, from the first token of the statement through its last. Trailing whitespace and comments do not count. Reject a directive with no following statement in its block. If several directives follow each other, match all of them to that statement. A caret points to the token under it on the preceding source line in the de-prefixed text. Reject a caret on whitespace, an ambiguous tab alignment or a missing target.
3. Reject a `compile_fail` block that has no directive. In a block that has directives, use each diagnostic once. Match its code and start position against token targets first, then statement targets. For a repeated code require the same number of distinct diagnostics. Match a diagnostic to the smallest selected token or statement that contains its start. Do not count related-information notes. Reject each of these on its own: a syntax error, a missing export, an unresolved module, a suppression comment, and a directive with no target. Two calls in one statement can still produce the same error. An author can tell the two errors apart by pointing at a token in each call. A missing export stays a rejected failure even when the author expects TS2305, so in v1 an author cannot use an example to show that a name is private. Never execute negative blocks.
4. For each `^?` expectation, generate a small piece of type-only code, called a probe. If TypeScript reports an error in the probe, the expectation is wrong. This way, Snoot does not need the type-query API. Report both types on failure. Reject ambiguous bindings and invalid expected types. Prove that adding the probe does not change the type of the original binding.

   The probe compares the expected type with the declared type of the binding above the caret. Put the probe inside a function declaration, in the same block as the binding. A bare `typeof` beside the binding is wrong, because it gives the narrowed type: after `const c: string | number = 1` it gives `number`. We tried the function form on both TypeScript versions, and TypeScript gave the declared type for an annotated union, a tuple, a literal, and a local alias inside a generic function. We have not tested private class members, or a binding that the example uses later.

   Compare by identity, because mutual assignability is too weak. The conditional type `(<T>() => T extends A ? 1 : 2)` tests identity. In a TypeScript 7.1.2 trial, a probe that tested assignability passed for a dropped optional property, a nested `any`, a top-level `any` and a changed `readonly`. A probe that tested identity failed for all four, as it should. It passed when only the order of a union differed, and failed for `42` against `number`. It also fails for `{ a: 1 } & { b: 2 }` against `{ a: 1; b: 2 }`, so the author must write the type in its inferred form.
5. Validate value expectations in a separate overlay, at the place where the author wrote them. Diagnostics for the author's own code come only from the untouched program, so an expected value that narrows a variable cannot change those diagnostics. At run time, leave a `const` declaration as written and add the comparison after it. For an expression statement, capture its value in place. Test an annotated tuple, a later use of the binding, and a trace that shows one evaluation of the subject and then one of the expectation, with top-level `await`. Never pass the expected value as contextual input to the original expression. Add the comparisons to the example once, and run that same code on every runtime. Preserve evaluation order, the scope of each binding, and top-level await. Reject an unsupported transform at its original range.
6. For `should_throw`, keep imports and setup outside a narrow catch around the final marked expression. Match the named built-in constructor with `instanceof`, inside the process that runs the example. The harness saves the built-in constructors before user code loads, so the harness does not mistake a local class called `TypeError` for the built-in one. Start with `Error`, `TypeError`, `RangeError`, and `SyntaxError`. When the author gives a message, compare it with the error's `message`, exactly or up to a trailing `...`. Validate outside the catch. Reject `import()` anywhere in the marked expression, including inside a nested call. A library can itself throw a matching error for another reason, and Snoot cannot tell the difference.

## Execution and publication

Test the built package from a separate project, called the consumer, for each runtime and each set of import conditions. Pack the fixture package and install it into a clean consumer with no source aliases. Check each supported TypeScript condition set, then run against real runtime resolution. Record the compiler version, the declaration file that TypeScript used, the export conditions, and the runtime version. Where possible, also record which built file the runtime loaded. Give each build in a fixture its own marker value, so that the test fails if a runtime loads the wrong build, even when every process exits successfully. Report unobserved paths as unknown.

For the first runtime experiment, create a private mirror preserving relative paths, package boundaries and module kind. Exercise a package self-import and a relative sibling on each runtime. Compare results with running the equivalent authored module in a disposable copy. Resolve how to handle dependencies, symlinks and native TypeScript stripping in the same experiment. Reject unsupported syntax or layouts explicitly. If Snoot had to resolve an import in a different way, report the example as failed. We ran a first trial on Node 26, Bun 1.5, and Deno 2.9, with a mirror made of links. Each runtime resolved five kinds of import as it did in a full copy: the package itself, a relative file, a `#` import, a workspace package, and an installed package. Paths differ, because Node and Bun report the original file and Deno reports the mirror. Do not claim portability for a target before the full comparison passes.

An example that imports its own package by name usually resolves to built output. If the source changed and nobody rebuilt, the runtime runs the example against old code, and the example passes. A maintainer can configure a build command, which Snoot runs before `test` and before consumer checks. A build can exit with zero and leave an old file in place, for example when a generator reads a file that nobody listed. So Snoot copies the project without its output folders, runs the build in the copy, and accepts only the files that this build wrote. Snoot never deletes a file in the user's project, because Snoot could then delete source code if a setting were wrong. It hashes the inputs before and after, and rejects the run if they changed. The hashes alone would not reveal an old output file. A linked workspace package or a project reference has its own output. The maintainer must configure a build for each one, and Snoot otherwise reports an example that loads such output as unverified. Without a build command, report self-imports that resolve to built files as unverified, and fail in CI.

Each adapter receives an immutable plan with revision, source, assertions, module identity, timeout and maps. Use a separate control channel for harness outcomes. An example cannot pass by printing a false report. Success requires a successful exit and exactly one valid final report. A missing, repeated, or malformed report is a failure, even when the exit code is zero. The harness saves every built-in it uses before user code loads. Each adapter starts every example in a separate process group, and ends whatever remains in that group. A child process that leaves the group can keep running, and we must say so in the documentation. An example has the same permissions as the harness, so these measures do not stop an author who writes code to deceive Snoot. The report on a failed run says whether the failure came during loading, setup, the marked expression, an assertion or teardown, or whether the run timed out. Never execute untrusted workspace examples from the editor.

Generate the API model with declaration comments intact. Link a public item to its original declaration and normalized overload signature, and record which source example each published example came from, until the page is written. Several re-exports can link to one declaration. When someone reorders overloads, Snoot must still show each example with the right overload. Fail on ambiguous matches. Standard [TSDoc inheritance](https://tsdoc.org/pages/tags/inheritdoc/) excludes `@example`. Verify renderer behavior with an explicit fixture.

The full copy is the original checked example after removing documentation and hiding prefixes. Keep the directive comments in the full copy. The renderer may leave out setup, or replace a directive with a label, only in the short view. Compare both views to deterministic projections of the same record. Extract the full copy again and check it in its declared consumer context. If an example has a relative import, the page must say where the reader has to put the file.

`snoot test` writes a result for each example. The key of a result has the example's identity (file, declaration, overload, and position), its exact source, the resolved files it ran with, the runtime, and the TypeScript version. Source text alone is not enough, because two packages can have the same example and import different code. The rendered page includes each example's identity and mode, since the visible fence is a plain `ts`. `snoot doc` states that an example ran only when a stored result shows that. Snoot never uses a result from another revision to say that an example ran.

## Language server contract

Run a single upstream TypeScript LSP process by default. Record the version of the TypeScript SDK, and connect through the API session that VISION.md describes. Keep TypeScript-specific calls behind one adapter. With TypeScript 7.1.2, we have connected and run basic queries. We have not measured latency or tried a later release.

### State and lifetime

- Track a server generation and project revision in addition to document versions. Increase the revision whenever Snoot sees a change that could affect the example: an edit, or a change to the configuration, a dependency, or the project. Invalidate all projects when ownership is uncertain.
- Forward changes before requesting a snapshot. The LSP stream and API pipe are independent. TypeScript 7.1.2 updates a project in its snapshot only when it answers an ordinary request about that project. So after the latest edit, send a cheap request for a file in the same project, await the reply, then take the snapshot. Do not rely on a request for another project, or on one sent before the latest edit. In [an experiment](research/README.md), 200 of 200 snapshots were stale after either mistake, and 29 of 30 were stale when we repeated the test with another project. The reply still does not prove freshness, so look for evidence in the snapshot itself. The 7.1.2 API has calls that return a program's source files and its compiler options. For every file that changed since the last accepted snapshot, compare the snapshot's text with the editor's buffer or the disk. After a tsconfig change, compare the options with the parsed file. For an added file, look for it in the program's list of files. Withhold the result until all the contents match. In 1,700 trials, the contents matched exactly when the checker's answer was right. We have not tested removed files.

  Repeat the experiment for each new TypeScript version, with a completion whose answer changes when an unsaved dependency changes. As a control, use a snapshot from before the edit. Snoot must refuse that snapshot. Then repeat for a tsconfig change and a change on disk. Many successful runs do not prove that a snapshot is always current, because a rare order of events may not occur in any of them. If Snoot cannot show that a snapshot is current, it withholds the result and tells the user why. Do not release the editor proxy for a TypeScript version until this experiment passes on it.
- Give every request, snapshot pair, and upstream process a generation number, and ignore a reply from an older generation. A restarted server can reuse request IDs. While the client is connected, the step function alone sends the final reply to a request. Canceling a request and releasing its snapshot are separate events, because a query can still use the snapshot after the cancellation. Replay this sequence in a test: four live pairs, a cancellation on a retiring pair, two queued revisions, a restart, then the old reply and the old release. Bind each query to a revision. When a newer request replaces an older one, the proxy answers the older one with a cancellation or a content-modified error. Resolve every request exactly once. Discard stale diagnostics, schedule fresh work and invalidate handles on restart.
- Start with one active and one retiring snapshot pair per project, at most four live pairs per proxy. A pair comprises a base and its overlay. When several requests wait, keep only the work for the latest revision. Do not create another pair at capacity. Release a pair when the last query that uses the pair has ended. Cancel a query when a newer one replaces it. If a query about an example has to wait for a pair, limit the wait, and then return an error that lets the editor try again. Ordinary traffic must continue.
- Stress with 100 edits during a delayed completion. Check that Snoot never exceeds the limit on pairs, never publishes a stale result, answers the latest request, and has no pairs left after shutdown. A limit on pairs does not limit memory. So run bare TypeScript on the same workspace with the same edits, and compare peak memory, settled memory, p95 latency, and cold startup.

### Protocol and edits

Maintain separate request tables for each direction, including internal requests. Route cancellation to the corresponding translated ID. Preserve unknown messages. Keep stdout exclusively for LSP. Negotiate only supported capabilities and honor the client's position encoding.

For merged pull diagnostics, the proxy creates the result IDs that the client receives. Track upstream IDs separately. Return unchanged only if both upstream and example results match the client's previous result. If the upstream cache is missing, request a full report. For push, keep the latest compatible results from the TypeScript server and from Snoot, and clear removed examples without erasing ordinary diagnostics. Advertise pull diagnostics only when both the client and the upstream support them, and otherwise use push. Test both modes with simulated peers before claiming support in an editor.

A `completionItem/resolve` request has no document URI. Wrap each item's `data` with its origin and session generation, and unwrap it before forwarding an ordinary item upstream.

Translate source positions, ranges and inserted text separately, because a position can be mapped back when inserted text cannot. When Snoot rewrites an example to run it, combine the map of the rewrite with the map to the source. Map local definitions into the example and external definitions to real source. Validate multiline text against JSDoc prefixes, indentation, hidden lines, CRLF and Unicode. Check every edit, including deferred completion resolution. In v1, offer a completion only if it is one insertion on one line, at a position that Snoot can map to the source. Suppress unsafe items entirely, including any that insert more than one line. Never silently drop a required import. In an editor that does not ask for completions inside comments, test a completion that the user asks for by hand.

If attachment fails, keep forwarding ordinary LSP messages, and show the user a message that Snoot does not work inside examples. A future separate compiler requires explicit configuration. Compare the proxy with two other designs in the same scenarios: a command line that watches files, and a sidecar, which is a second language server that answers only inside comments. A sidecar can receive unsaved text too. For all three designs, measure the stale answers, the memory, and the number of LSP messages. The owner then decides whether to switch.

## Delivery and evidence

The last column has changes that must make each milestone's tests fail. All five milestones are required for v1. Give each its own task and review. We ran three experiments first, because their results could change the design. We tried to learn whether a snapshot is current, whether imports resolve in a private mirror, and whether one small example works from end to end. For the third, we ran a rewritten assertion, changed a file that a generator reads, and checked which result belongs to which example. [The results](research/README.md) are in this repository. For a release, compare the recorded runs with the declared runtimes, and fail the release if one was skipped.

| Milestone | Acceptance evidence | Deliberate failure |
| --- | --- | --- |
| 1. Discovery and check | The CLI checks the public example and its inferred types, on TypeScript 6.0.x and 7.1.x. Locations are exact. The report shows whether the command selected no examples or ignored them all, and counts the fences that the command did not select. | Widen the return to `any`, drop an optional property, move TS2345 to a neighboring statement, add a surplus error, put two errors of one code in one statement, add `@ts-expect-error`, or cut a fence with `*/`. Remove the package export and confirm that the message identifies the missing export. |
| 2. Runtime | The same portable examples pass on Node 24, Node 26, Bun 1.5, and Deno 2.9, with independent consumer checks. The harness compares Effect and neverthrow values with the project's own copy of each library. | Select a wrong conditional build, change source without rebuilding, move a relative import, throw the expected class during setup, use an import that fails only under Deno, forge stdout, hang, or leave a child process running |
| 3. Docs | Recheck full copies, match overloads and render hidden setup accessibly | Swap overloads, drop a required hidden import, publish a stale revision, or cause a side effect during `check` or `doc` |
| 4. Editor | All three editor features work in Neovim, Zed, VS Code, and Helix, each with one upstream server | Interleave edits under a controlled upstream delay, edit only a dependency, refresh a tsconfig, collide bidirectional request IDs, remove a fence during pull, offer a completion with an extra edit, or restart upstream |
| 5. Release | Repeatable matrix with exact SDK and runtime versions, resource measurements and declared limitations | Mix revisions, omit an advertised runtime, run an unsupported TypeScript version, or substitute a different compiler silently |

Add tests with generated text. In one kind, map each position to the example and back, and expect the same position. In the other, make an edit that Snoot cannot map, and expect Snoot to refuse the edit. Include tabs, blank lines, CRLF, longer Markdown fences, and characters with combining marks. Test astral characters under both UTF-8 and UTF-16 positions. Whoever fixes a bug adds the smallest fixture that shows it. The following features are not in v1, and the owner decides when to add each one: auto-import, rename, references, custom themes, process pools, and a separate fallback server.

The first item after v1 is setup in a separate file, and an author connects the file to an example by the example's title.

Some acceptance runs need more than an agent's sandbox: npm access, the three runtimes, four real editors and a large workspace. Before a task starts, the coordinator, an agent that runs the implementation and review sessions for the owner, decides who does each acceptance run.
