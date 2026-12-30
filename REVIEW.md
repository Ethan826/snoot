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
| F14 | Partial | The scope is recorded as approved above. The two editors and the version matrix are still open. |

## Open product decisions

1. Which two editors must v1 support?
2. Which versions of TypeScript, Node, Bun and Deno must v1 support?
3. May Snoot run a project's build command before testing? The plan assumes it may, when configured.
4. What should Snoot do in a project that uses TypeScript 6.0.3? Hodos, Heald, Cringle and Tarlatan all do today, partly because typescript-eslint does not accept 7. Snoot could run on the project's 6.0.3, bring its own 7.1, or refuse. Its own 7.1 could disagree with the project's build, and a refusal would shut out all four. This plan assumes 7.1.x.
5. Should setup be allowed in a separate file? Hidden `# ` lines work on a rendered page. Agents read some Markdown raw, so each hidden line there costs them attention. A setup file matched to an example's title would avoid that.
6. Should `// =>` compare Effect values? The vision allows primitives, arrays and plain records. Most examples in Effect projects return `Option`, `Result` or `Exit`. The harness may not load `effect` itself, so an opt-in comparison would have to use the project's own copy.
7. Should Snoot count the code fences that it did not select, by language, and offer to fail on them? Otherwise a `tsx` fence that nobody checks appears in no report. The recommendation is yes.

Questions 4 to 7 came from the Skills session on 2026-12-29. It suggested Heald and its own Effect checks as early users. The owner has not agreed to either.
