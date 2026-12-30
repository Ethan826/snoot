# M1a: find the code fences in a comment or a page

This is a draft. Ethan Kent, the owner of Snoot, has not approved it for implementation.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Where this fits

Milestone 1 is `snoot check`. The work is too large for one Tarlatan session, so we split it into six tasks. An agent that did not write the code reviews each one.

| Task | Result |
| --- | --- |
| M1a, this one | Find the fences in a comment or a Markdown page, and decide whether Snoot selects, passes over, or refuses each one |
| M1b | Build an example's complete TypeScript, with hidden lines, the `## ` escape, and a map back to the source |
| M1c | Read `// =>`, `^?`, and `expect-error` directives, and match them with diagnostics |
| M1d | Check examples with TypeScript 7.1.x |
| M1e | Check the same examples with TypeScript 6.0.x |
| M1f | The command: find files, run the checks, and report counts |

M1a to M1c are pure functions. They do not read files or call a compiler.

## Problem

Snoot has to find every code fence and report what it did with each one. The worst failure is a fence that Snoot leaves out of the report, because the author will believe that Snoot checked the example.

We counted 80 TypeScript fences on 2026-12-29 in Hodos, in Heald, and in the effect-v4 skill. All 80 open with `ts` alone, so Snoot would treat them as ordinary examples.

We tried @microsoft/tsdoc 0.17.1. For each fence, the package returns the language line and the code, but not their position in the source. The package also refuses a fence of four backticks. So use the fence rules in [CommonMark 0.31.2, section 4.5](https://spec.commonmark.org/0.31.2/#fenced-code-blocks), for comments and for pages.

## What to build

1. In `src/domain`, types for a source line with its offset, a fence, and the decision about a fence.
2. In `src/format`, a function that turns a documentation comment into lines, and one that turns a Markdown page into lines. Each line has its text and the offset where that text starts in the file. For a comment, remove `/**` and `*/`. From each line after the first, remove the leading spaces and tabs, one `*`, and one space after the `*` if there is one. Leave a line that has no `*` as it is.
3. In `src/format`, a function from lines to fences. A fence has its opening line, its language line, its content lines, and whether it was closed. A fence that is never closed runs to the end of the text, as in CommonMark.
4. In `src/features`, a function from a fence to one of three decisions. A selected fence has its mode and the data for that mode. A fence that was passed over has its language. A refused fence has the reason.

The caller passes the text and the offset where the text starts.

## Input domain

- The input is any string. Every function returns a value for every string and never throws.
- Offsets count UTF-16 units, as TypeScript does. Lines end with LF or CRLF. A CR alone does not end a line.
- A fence can be indented by up to three spaces. Remove the same number of spaces from its content lines, or as many as a line has.
- Some lines outside a fence would open one, except that they are indented by four or more columns. Such a line can open a fence inside a list, which Snoot will not read yet. Report the line as refused, with the reason `UnsupportedIndent`.
- Snoot will not read block quotes yet either. If a line outside a fence starts with `>`, or with a list marker such as `-` or `1.`, and then opens a fence, report the line as refused, with the reason `UnsupportedContainer`.
- CommonMark does not treat a line as a fence when the text after its three backticks contains another backtick. The author of ```` ```ts ignore reason="needs `x`" ```` still meant to open one. If such a line starts with three backticks and then `ts` or `typescript`, report the line as refused, with the reason `BacktickInLanguageLine`. Then read on as CommonMark does.
- For a page with front matter or MDX, treat the text as Markdown and do nothing special.

## Rulings

1. Owner: Snoot selects a fence whose language is `ts` or `typescript`. The modes are `no_run`, `compile_fail`, `should_throw`, and `ignore`. A fence has one mode at most. (VISION.md)
2. Owner: `ignore` needs a reason, written `reason="..."`. An empty reason is refused. (VISION.md)
3. Owner: `import.meta.vitest` on the language line marks an ordinary example. (VISION.md)
4. Owner: Snoot counts the fences that it passed over, by language. Fences with no language have one separate count. (REVIEW.md)
5. Coordinator, 2026-12-29: refuse every other word on the language line of a `ts` fence, such as `ts twoslash`. Matching is exact, so Snoot passes over a fence whose language is `TS`, and counts it as `TS`.
6. Coordinator, 2026-12-29: refuse a selected fence that is never closed. If a fence in another language is never closed, count it and mark it as not closed.
7. Coordinator, 2026-12-29: to write a reason that contains a backtick, the author opens the fence with `~~~`.
8. Owner, 2026-12-29: accept `name="..."` beside `import.meta.vitest`, as in `ts import.meta.vitest name="adds two numbers"`, and keep it as the title. Refuse an empty name, and refuse `name` without the marker.

## Tests

Write a test for each row. The test must fail for the wrong program.

| Fact | Wrong program |
| --- | --- |
| For every content line, the source text at its offset equals the line | Counts characters instead of UTF-16 units. Use an emoji before the fence and inside it. |
| The offsets are also right in a file with CRLF line endings | Leaves the CR in the text, or moves each later offset by one |
| A blank ` *` line in a comment is an empty content line | Drops it, and moves every later line |
| A fence of four backticks can contain three | Closes at the inner fence |
| Backticks do not close a tilde fence | Compares only the length |
| A closing line can have trailing spaces, and cannot have other text | Closes at `` ```ts `` |
| `ts compile_fail no_run` is refused | Uses the first mode, or the last |
| `ts ignore` with no reason, and with `reason=""`, is refused | Accepts the word alone |
| `reason="..."` beside another mode is refused | Drops the reason without a report |
| `name="..."` beside the marker becomes the title, and is refused anywhere else | Drops the title without a report |
| `tsx`, `js`, and no language are each counted apart | Counts only the fences it selects |
| A fence is refused after `- `, after `> `, and after four spaces | Leaves any of them out of the report |
| A backtick in the language line of a `ts` fence is refused | Reads the line as ordinary text, and says nothing |
| A comment indented by a tab or by eight spaces gives the same fences as one with no indent | Removes only one space before each `*` |
| An unclosed `ts` fence is refused at its opening line | Treats the rest of the page as an example |
| Every line that opens a fence, or that the input domain says to report, appears in exactly one decision | Drops a refusal, or reports a fence twice |

Write the first and the last rows as properties over generated text as well as examples. `@effect/vitest` can generate the text, so no new package is needed. Include the comment on `char` from Heald as one example:

```text
/**
 * One code point of input.
 *
 * @example
 * ```ts
 * const pair = Result.all([char("a"), char("b")])
 * ```
 */
```

## Rules

- Load decision-core-architecture, effect-v4, readable-functional-code, exact-and-total, and test-first before writing.
- Add no package. Do not edit `tools`, `.claude`, `eslint.config.js`, `eslint.layers.json`, a lockfile, or another document.
- Use `FenceMode` from `src/domain/fence-mode.ts`. Do not write its words anywhere else in `src`.
- Do not loosen a check or an existing test.
- If a gate rejects correct code, stop and report the rule and the line.

## Done when

- `bun run verify` passes. The implementer may run `bun run verify`, `bun run check`, and `bun run test`, exactly as written and with no arguments. After the handoff, the coordinator runs `bun run verify` again.
- The implementer writes each test before the code, and runs the whole suite to watch the new test fail.
- In the handoff, the implementer lists the test for each row of the table and the message that the test gave when it failed.
- Some existing tests write to a temporary folder and start other processes. Nobody has tried those tests in the implementer's sandbox. If the sandbox refuses a test, the implementer lists that test in the handoff. The coordinator then runs that test, and counts the work as complete if it passes.
