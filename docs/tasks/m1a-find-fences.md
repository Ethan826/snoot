# M1a: find the code fences in a Markdown page

This is a draft. Ethan Kent, the owner of Snoot, has not approved it for implementation.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Where this fits

Milestone 1 is `snoot check`. The work is too large for one Tarlatan session, so we split it into seven tasks. An agent that did not write the code reviews each one.

| Task | Result |
| --- | --- |
| M1a, this one | Find the fences in a Markdown page, and decide whether Snoot selects, passes over, or refuses each one |
| M1b | Do the same for the `@example` blocks of a documentation comment, and read their titles |
| M1c | Build an example's complete TypeScript, with hidden lines, the `## ` escape, and a map back to the source |
| M1d | Read `// =>`, `^?`, `// throws`, and `expect-error` directives, and match them with diagnostics |
| M1e | Find the comments in a TypeScript file, and check examples with TypeScript 7.1.x |
| M1f | Check examples with TypeScript 6.0.x |
| M1g | The command: find files, run the checks, and report counts |

M1a to M1d are pure functions. They do not read files or call a compiler.

## Problem

Snoot has to find every code fence and report what it did with each one. The worst failure is a fence that Snoot leaves out of the report, because the author will believe that Snoot checked the example.

Use micromark 4.0.3, which the owner approved. micromark follows the CommonMark rules. In [our trial](../../research/README.md), micromark gave the exact position of every fenced line on the pages that we tried. `research/fences.mjs` shows how to call micromark and which events to read. The script does not read blank lines, because micromark reports only a line ending for each of them.

Snoot needs a rule of its own for one mistake. Suppose an author writes three backticks to open a fence, and writes another backtick later in the line. Under CommonMark, that line does not open a fence. The author's closing line then opens one, and the next example becomes part of its content.

A page can also start with a byte order mark, the invisible character U+FEFF. micromark 4.0.3 does not count the mark, so every offset from micromark is one too small. With those offsets, Snoot would read the wrong language for a `ts` fence, and pass the fence over.

## What to build

1. In `src/domain`, the types: a line of text with its offset, a fence, a line that failed to open a fence, and the decision about a fence or a failed line.
2. In `src/format`, `readFences`. It takes the text of a page and returns the fences and the failed openings, in the order of the page.
3. In `src/features`, `decideFence`. It takes one fence or one failed opening and returns a decision.

A fence has the offset of its opening line, the text after the backticks or tildes with its offset, the content lines, and whether it was closed. Include blank content lines. The text of each line is the source text at the line's offset.

A decision is one of three:

- Selected. It has the mode, if there is one, the reason of an `ignore`, and the title, if there is one.
- Passed over. It has the language, if there is one, and whether the fence was closed.
- Refused. It has every problem that Snoot found, in the order of the text. There is at least one.

Every decision has the offset of the opening line.

## The opening line

After the backticks or tildes, the first word is the language. Snoot selects `ts` and `typescript`. The rest is a list of words, with spaces or tabs between them, in any order. Read the source text, and do not apply Markdown escapes to it. Each word has one of these forms:

- a mode: `no_run`, `compile_fail`, `should_throw`, or `ignore`
- the marker `import.meta.vitest`
- `reason="..."` or `name="..."`, where the value is any text without a double quote, and can contain spaces

If a value has no closing double quote, split its text at spaces and tabs as usual. Each piece that has none of these forms is then an unknown word.

These are the problems:

| Problem | When |
| --- | --- |
| `UnknownWord` | A word has none of these forms |
| `RepeatedWord` | A mode, the marker, a reason, or a name appears twice |
| `SeveralModes` | Two different modes appear |
| `MarkerWithMode` | The marker appears with a mode |
| `MissingReason` | `ignore` has no reason, or its reason has only spaces |
| `ReasonWithoutIgnore` | A reason appears without `ignore` |
| `EmptyName` | A name has only spaces |
| `NameWithoutMarker` | A name appears without the marker |
| `NeverClosed` | A selected fence was not closed |
| `NotOpened` | The line failed to open a fence |

Each problem has an offset, and the problems of a decision are in the order of their offsets. `NeverClosed` and `NotOpened` have the offset of the opening line, and `MissingReason` has the offset of `ignore`. When two words cause a problem together, as in `RepeatedWord`, `SeveralModes`, and `MarkerWithMode`, use the offset of the later word. Every other problem has the offset of the word that caused it. If two problems have the same offset, follow the order of the table.

A failed opening is a line that starts with three or more backticks and then `ts` or `typescript` as a whole word, with or without spaces between them. The line is in a paragraph, or in the text of a heading that is underlined with `=` or `-`. Skip list and quote markers before the backticks, as micromark does.

## Input domain

- The input is any string. Both functions return a value for every input and never throw.
- Offsets count UTF-16 units from the start of the page. A byte order mark counts as one unit.
- The words line, list, quote, and fence have their CommonMark meanings.
- A fence inside an HTML comment or inside indented code is not a fence in CommonMark. Do not report it, because a reader of the page does not see it as an example.
- MDX is not part of this task.

## Rulings

1. Owner: the languages, the four modes, the marker, and the rule that `ignore` needs a reason. (VISION.md)
2. Owner, 2026-12-29: `name="..."` beside the marker is the title.
3. Owner, 2026-12-29: Snoot fails the run when it cannot accept an opening line. `decideFence` returns the refusal. The command that we build in M1g fails the run.
4. Owner, 2026-12-29: use micromark. Only `src/format` may import it.
5. Coordinator, 2026-12-29: match words exactly. Pass over a fence whose language is `TS`, and give `TS` as its language.
6. Coordinator, 2026-12-29: report all the problems of a line together, so that an author can fix them at once.
7. Coordinator, 2026-12-29: refuse the marker beside a mode. The marker stands for an ordinary example.

## Tests

Write a test for each row. The test must fail for the wrong program. Compare the whole result, including the parts that the row does not mention.

| Fact | Wrong program |
| --- | --- |
| The offsets are right after an emoji, with LF, and with CRLF | Counts characters, or counts each CRLF as one |
| The offsets and the language are right after a byte order mark | Uses the offsets from micromark unchanged |
| A blank line inside a fence is a content line, with its own offset | Drops blank lines |
| A fence of four backticks keeps three backticks as content | Closes at the inner fence |
| Fences in a list, in a nested list, and in a quote are found | Reads only fences at the left edge |
| Each mode alone is selected, and so is no mode, for both languages | Refuses everything, or knows one language |
| Two modes are refused in either order, and so is one mode twice | Takes the first, or the last |
| The marker alone is selected, with no mode | Refuses the marker, or gives it a mode |
| The marker is refused beside each mode, in either order | Ignores the marker |
| The marker, a reason, and a name are each refused when they appear twice | Checks only modes for repeats |
| `ignore` with a reason is selected, and has that exact reason | Refuses every `ignore`, or trims the reason |
| No reason, `reason=""`, and `reason="  "` are each refused | Checks only that the word is there |
| A reason on an ordinary fence is refused, and on `no_run` too | Checks only fences that have a mode |
| A name beside the marker is the title, and alone is refused | Drops the title |
| `name=""` and `name="  "` beside the marker are each refused | Accepts an empty title |
| A reason whose quote is never closed is refused | Takes the rest of the line as the reason |
| `ts twoslash` is refused as `UnknownWord` | Passes it over |
| A line with two problems reports both | Stops at the first |
| `tsx`, `TS`, and no language are passed over, each with its language | Lowers the case, or gives all three one name |
| An unclosed `ts` fence is refused, and an unclosed `js` fence is passed over, with a decision that records that nobody closed it | Treats both alike |
| A backtick in the opening line gives `NotOpened` at that line | Reports only the fence that the closing line opened |
| The same line gives `NotOpened` when `---` or `===` follows it | Looks only in paragraphs |
| A fence of tildes with a backtick in its opening line is a fence | Applies the rule for backticks to tildes |
| `tsx` with a backtick in its opening line gives no `NotOpened` | Compares only the first two letters |
| A fence in an HTML comment is not reported | Searches the lines of the page |

The table of problems also needs a test for every row. Write those cases as one list with an entry for each problem, and let the compiler reject the list if a problem is missing.

Add two properties over generated pages, some of which start with a byte order mark:

- For any text, each line's text equals the source text at its offset, and neither function throws.
- Build a page from parts whose answers are known, such as a paragraph, a list with a fence, or a fence of each mode. Record the offset and the expected decision of each part while building. The result has exactly those decisions, in that order. Do not compute the expected answer with `readFences` or micromark.

`@effect/vitest` can generate the input, so no new package is needed.

## Rules

- Load decision-core-architecture, effect-v4, readable-functional-code, exact-and-total, and test-first before writing. They are in `.claude/skills`. Read those files, and do not change them.
- Do not add a package. Do not edit `tools`, `.claude`, `eslint.config.js`, `eslint.layers.json`, a lockfile, or another document.
- Take the mode words from `FenceMode` in `src/domain/fence-mode.ts`. Lint refuses a mode word anywhere else, in tests too, unless the word is part of a longer string.
- Tests in `test/format` cannot import `src/features`. Put a test that uses both functions in `test/program`.
- A source or test file has at most 250 lines. In `src`, loops and recursion fail the lint, and every export needs TSDoc.
- Do not loosen a check or an existing test. If a gate rejects correct code, stop and report the rule and the line.

## Before the session opens

The coordinator does these first:

1. Run `bun run setup` and `bun run verify` in the Tarlatan worktree.
2. Find out which of the existing tests the implementer's sandbox allows. Some of them write to a temporary folder and start other processes. Tell the implementer the result.

## Done when

- The implementer has written each test before the code that it tests. Begin with functions that compile and return a wrong value, so that a new test fails on its assertion and not on a missing module.
- The implementer has run `bun run verify`. The implementer may also run `bun run check` and `bun run test`, exactly as written and with no arguments. If the sandbox refuses a part of these, the implementer lists that part in the handoff, and the coordinator runs it.
- The handoff lists the test for each row, and the message that the test gave when it failed.
- The coordinator has run `bun run verify` on the result, and every check and test passed.
