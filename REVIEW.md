# Snoot design decisions

The first architectural review was Tarlatan operation `my9hr74o-gvlk67`, based on `24b3510`. This is a design response. It records no formal Tarlatan rulings. See [the vision](VISION.md) and [the plan](ARCHITECTURE.md).

The approved scope includes a full copy of examples with hidden setup, syntax-aware diagnostic matching with optional token targets, semantic inferred-type tests in v1, one shared compiler by default with explicit opt-in required for any fallback, and a first release including the editor proxy. The detailed implementation choices and resource limits remain proposals.

| Finding | Response | Reason and action |
| --- | --- | --- |
| T1 | Reject as a product defect | Tarlatan supplied its own questions and output schema. Future reviews should assess the proposal directly. |
| T2 | Reject as an API blocker | The local 7.1.2 probe exercised these calls. This provides no guarantee about later SDKs. Probe capabilities and preserve normal editing on failure. |
| T3 | Accept | The core is runtime independent. Resolution uses actual target conditions. |
| T4 | Accept | Invalidate on observed project changes, test cross-transport freshness and cap retained pairs even with delayed requests. |
| T5 | Accept | Separate bidirectional requests and cancellation, own merged diagnostic IDs, test manual completion and negotiated encodings. |
| T6 | Accept | Text reconstruction differs from position mapping. Suppress suggestions requiring unsupported edits. |
| T7 | Partial | Different builds are valid. Test the built consumer and target-specific contracts separately, including silent branch divergence. |
| T8 | Accept | Matching a line and code allowed a neighboring call to satisfy an obsolete expectation. Bind to syntax, consume diagnostics once and isolate the expression expected to throw. |
| T9 | Partial | Full copies and overload identity matter. Standard [TSDoc](https://tsdoc.org/pages/tags/inheritdoc/) excludes examples from inheritance. Test the actual renderer. |
| T10 | Partial | A sidecar can see unsaved buffers. Keep sharing as the default and measure its cost against alternatives before claiming savings. |
| T11 | Partial | Add transform parity, malformed comments, inference isolation and empty selections to fixtures. Runtime-specific syntax needs a stated support matrix. |
| T12 | Partial | Product scope is settled above. Filter unsafe completions in v1. Review formatting and severity are workflow choices. |

## Decisions on 2026-12-29

The owner settled two points after the reviews. They replace the earlier proposal for homemade `Option` and `Result` types.

- Use the `effect` package, including its `Option` and `Result` in the core. Snoot needs supervised processes, timeouts and concurrent cancellation. We considered Cringle, our own library. Its handlers and cleanup are still a prototype, it has no timeout helper or parallel combinator, and mixing the two libraries would mean converting values between them.
- Use a decision core. Pure decisions sit in `domain` and `features`, with technology in the layers around them.

## Second review

Tarlatan operation `my9i1u6i-m9q7gv` reviewed an earlier draft of these documents. It found nothing that blocked the architecture. These responses are proposals, except where a decision above settles them.

| Finding | Response | Reason and action |
| --- | --- | --- |
| F1 | Accept | All three documents now live in this repository. |
| F2 | Accept | The plan proposes a request fence and an experiment to test it before milestone 4. Freshness is unproven. |
| F3 | Accept | Each milestone gets its own task and review. |
| F4 | Accept | Add a build command and digest. Treat unverified self-imports as failures in CI. |
| F5 | Accept | Use a generated probe. A trial confirmed the hole, so compare by identity. |
| F6 | Accept | The core gets a restricted tsconfig. A trial confirmed what it catches. |
| F7 | Accept | The milestone table has the stronger counterexamples. |
| F8 | Reject | The marker belongs to the fence's opening line, as the @effect/doctest 4.2.2 README shows. It does not guard code. The vision now says so. |
| F9 | Partial | A directive binds within its own block. Expecting a missing export stays forbidden in v1. |
| F10 | Accept | `snoot test` writes a result file that `snoot doc` reads. |
| F11 | Accept | Specify resolve routing and diagnostic mode, and suppress multiline inserts. |
| F12 | Accept | Name who runs each acceptance test before its task opens. |
| F13 | Accept | Claim TypeScript 7.1.x only. |
| F14 | Partial | The scope is recorded as approved above. The answers below settle the editors and the versions. |

## Third review

Codex reviewed commit `363749b` in Tarlatan operation `my9ivevj-yarbq9`. It called eight findings blockers. The answers below change the design. Except where a trial is mentioned, nobody has tested them.

| Finding | Response | Reason and action |
| --- | --- | --- |
| A1 | Accept | The plan now says which layer does each part of the jobs that cross layers. |
| A2 | Accept | A trial confirmed three gaps in the import checks. A new rule covers source and tests, and a test tries every pair of layers. |
| A3 | Defer | The list of parsers is empty on purpose. Each one needs the owner's approval when milestone 1 adds it. |
| B1 | Accept | Add generation numbers, one place that replies, and a separate event for release. |
| C1 | Accept | A reply does not prove freshness. Look for evidence in the snapshot, and test with a control that is known to be stale. |
| D1 | Accept | A trial confirmed that the first probe saw narrowed types. A probe inside a function sees the declared type. |
| E1 | Accept | Check expectations in a separate overlay, and leave declarations as written. |
| F1 | Accept | Reject a `compile_fail` block with no directive. |
| F2 | Accept | Save the built-in constructors first, and refuse nested `import()`. |
| G1 | Partial | A valid report and a clean exit were already required. The plan now covers repeated reports and leftover processes, and says what it cannot prevent. |
| H1 | Accept | Accept only files that this build wrote. |
| I1 | Accept | A result now identifies the example and the files it ran with. |
| J1 | Accept | Add an early experiment that goes from end to end. |
| P1 | Settled | See the answers below. |

## Answers on 2026-12-29

The Skills session raised four needs. The owner answered each one.

- `snoot check` supports TypeScript 6.0.x as well as 7.1.x. Hodos, Heald, Cringle and Tarlatan all use 6.0.3 today. The editor proxy stays on 7.1.x.
- `// =>` can compare Effect values when a project turns that on. The owner asked for fp-ts and neverthrow too, if they were cheap. A trial found that fp-ts values are plain records, so they already work. Values from neverthrow are class instances, and need a small view.
- Snoot counts the fences it did not select, and can fail on them.
- Setup in a separate file is not in v1. It is the first item after v1.

The owner then answered the remaining questions.

- v1 supports four editors: Neovim, Zed, VS Code, and Helix. VS Code probably needs a small extension, and nobody has tried Zed.
- v1 runs examples on Node 24, Node 26, Bun 1.5, and Deno 2.9.
- Snoot may run a project's build command when the project configures one. Without it, an example that loads built files is unverified, and fails in CI.
- An expected throw can also match the message.
- `--only` runs the examples that match a title or a file.
- `## ` writes a real line that starts with `# `.
- Heald, Hodos, and the Effect checks in the skills repository try Snoot first.
- The three risk experiments come before milestone 1.

## Other languages

On 2026-12-29 we compared the design with the documentation of eight tools: [Rust](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html), [Python](https://docs.python.org/3/library/doctest.html), [Elixir](https://ex-unit.hexdocs.pm/ExUnit.DocTest.html), [Go](https://pkg.go.dev/testing), [Julia](https://documenter.juliadocs.org/stable/man/doctests/), [Haskell](https://github.com/sol/doctest), [Scala's mdoc](https://scalameta.org/mdoc/docs/modifiers.html) and [D](https://dlang.org/spec/unittest.html). An agent read the pages and reported on them. The report did not cover all of the Python page.

| Topic | Elsewhere | Snoot |
| --- | --- | --- |
| Expected result | Python, Go, Julia and Haskell compare printed text. Elixir compares values. Rust and D use assertions. | Compares values, like Elixir. This avoids most problems with spacing and print order. |
| Expected compile error | Rust and Scala require a failure. Their pages describe no check of which error it was. | Requires the code and the place. |
| Expected exception | Python and Elixir match the type and the message. Elixir accepts a trailing `...` for text that varies. | The first design matched the class only. v1 adds an optional message. |
| Examples nobody checked | None of the pages describes a warning. Julia says that docstrings of an unlisted module do not run. | Counts them, and can fail. |
| Skipping | Rust recommends a reason. | Requires a reason. |
| Shared state | Julia and Haskell can share a scope. Rust runs each example in its own process. | Never shares. A long tutorial must repeat its setup. |
| A real line that looks hidden | Rust writes `##` for a line that starts with `#`. | The first design had no escape. A Markdown heading inside a template string would lose its `# `, which changes the string. v1 adds `## `. |
| Running a few examples | Elixir selects by function or tag. | The first design had no way. v1 adds `--only`. |
| Updating expected results | Julia can rewrite them, and warns that it may change the wrong snippet. | Not planned for v1. Consider it later, as a change that the author reviews. |
| Speed | Rust compiles compatible examples together since its 2024 edition, and lets an example opt out. | Checks in groups and runs one process for each example. Measure before pooling. |
