# M1a: find the code fences in a Markdown page

Ethan Kent, the owner of Snoot, approved this task on 2026-12-30, and the code is in `src`. The owner made one change during the work, which is ruling 13.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Where this fits

Milestone 1 is `snoot check`. The work is too large for one Tarlatan session, so we split it into eight tasks. An agent that did not write the code reviews each one.

| Task | Result |
| --- | --- |
| M1a, this one | Find the fences in a Markdown page, and decide whether Snoot selects, passes over, or refuses each one |
| M1b | Do the same for the `@example` blocks of a documentation comment, and read their titles |
| M1c | Build an example's complete TypeScript, with hidden lines, the `## ` escape, and a map back to the source |
| M1d | Read `// =>`, `^?`, `// throws`, and `expect-error` directives, and match them with diagnostics |
| M1e | Find the comments in a TypeScript file, and check examples with TypeScript 7.1.x |
| M1f | Check examples with TypeScript 6.0.x |
| M1g | The command: find files, run the checks, and report counts |
| M1h | Find the fences in an MDX page. The owner has to approve a parser first |

M1a to M1d are pure functions. They do not read files or call a compiler.

## Problem

Snoot has to find every code fence and report what it did with each one. The worst failure is a fence that Snoot leaves out of the report, because the author will believe that Snoot checked the example.

Use micromark 4.0.3, which the owner approved. micromark follows the CommonMark rules. In [our trial](../../research/README.md), we compared the positions from micromark with known answers. `research/fences.mjs` shows how to call micromark and which events to read. The script does not read blank lines, because micromark reports only a line ending for each of them.

In the trial, we found three ways to miss a fence:

- An author opens a fence with three backticks, and writes another backtick later in the line. Under CommonMark, that line does not open a fence. The author's closing line then opens one, and the next example becomes part of its content.
- An author indents a fence too far inside a list. micromark reads the whole fence as part of a paragraph.
- A page starts with a byte order mark, the invisible character U+FEFF. micromark does not count the mark, so every offset from micromark is one too small. Snoot would then read the wrong language for a `ts` fence, and pass the fence over.

## What to build

1. In `src/domain`, the types: a piece of text with its offset, a fence, a failed opening, and a decision.
2. In `src/format`, `readFences`. It takes the text of a page and returns the fences and the failed openings, in the order of the page.
3. In `src/features`, `decideFence`. It takes one fence or one failed opening and returns a decision.

`readFences` splits the opening line into words, because only `format` reads text. `decideFence` says what the words mean.

A fence has these parts:

- the offset of its first backtick or tilde
- the words after the backticks or tildes, each with its offset
- whether the author closed the fence
- for a closed fence only, the content lines, each with its offset, including blank lines

The offset of a text is the position where the text starts in the page. The text of a content line does not include the line ending, the markers of a list or quote, or the indentation that is not part of the content under CommonMark. A blank line can have an empty text. Its offset is then the position of the line ending. Keep the characters of the page as they are, even a NUL, which micromark replaces.

A content line also has a number of spaces, which is almost always zero. CommonMark counts a tab as up to four spaces. When a fence is indented by two spaces and a content line starts with a tab, two of the four spaces are indentation, and the content starts with the other two. Those two spaces are not characters of the page, so record how many there are, and leave them out of the text. They come from the tab just before the offset. `sliceSerialize` in micromark returns the content with these spaces, and the page has it without them.

The code that we write in M1c will use only the content lines to build the TypeScript and its map. A fence that nobody closed has no content lines, because Snoot refuses it or passes it over, and no code needs them.

A failed opening has only the offset of its first backtick or tilde.

A decision is one of three:

- Selected. It has the mode, if there is one, the reason of an `ignore`, and the title, if there is one.
- Passed over. It has the language, if there is one, and whether the author closed the fence.
- Refused. It has a list of problems, with at least one. It also has a title if the line has a name that is not blank, with or without the marker. The title is the first such name. The report can then name the example.

Every decision has the offset of the fence or the failed opening.

## The opening line

Split the text after the backticks or tildes into words at whitespace. Whitespace is every character that `\s` matches in JavaScript, such as a space, a tab, or a nonbreaking space. The first version of this task said spaces and tabs, and the owner changed that on 2027-01-01, in [M1b4](m1b4-tsdoc-tags.md#rulings). A double quote starts a quoted part, which ends at the next double quote. Whitespace inside a quoted part does not split a word. A double quote with no other after it is an ordinary character. Read the source text, and do not apply Markdown escapes to it.

The first word is the language. Snoot selects `ts` and `typescript`, and passes over every other language. Each later word of a selected fence has one of these forms, in any order:

- a mode: `no_run`, `compile_fail`, `should_throw`, or `ignore`
- the marker `import.meta.vitest`
- a reason, `reason="..."`, or a name, `name="..."`, where the value has no double quote

So `reason="a"name="b"` is one word, and has none of these forms. A value is blank if it is empty or has only spaces and tabs.

These are the problems. The last column says which word gives the offset, and how often the problem can occur in one line.

| Problem | When | Where |
| --- | --- | --- |
| `UnknownWord` | A word has none of these forms | Each such word |
| `RepeatedWord` | The same mode, the marker, a reason, or a name came earlier in the line | Each such later word |
| `SeveralModes` | A mode comes after a different mode, and did not come earlier itself | Each such later mode |
| `MarkerWithMode` | The line has the marker and a mode | Once, at the first marker or the first mode, whichever is later |
| `MissingReason` | The line has `ignore`, and has no reason or has a blank first reason | Once, at the first `ignore` |
| `ReasonWithoutIgnore` | The line has a reason and no `ignore` | Once, at the first reason |
| `EmptyName` | The first name is blank | Once, at the first name |
| `NameWithoutMarker` | The line has a name and no marker | Once, at the first name |
| `NeverClosed` | The author did not close a selected fence | Once, at the start of the fence |
| `NotOpened` | The line is a failed opening | Once, at the first backtick or tilde |

List the problems in the order of their offsets. If two problems have the same offset, follow the order of the table. A failed opening has `NotOpened` and no other problem.

A failed opening is a line that looks like the start of a `ts` fence, in a place where micromark finds no fence. These two things are true of it:

- After any indentation, and any list or quote markers, the line has three or more backticks or tildes, then perhaps whitespace, and then `ts` or `typescript`. Whitespace or the end of the line comes next.
- micromark reads the line as part of a paragraph, or as the text of a heading that is underlined with `=` or `-`. The line does not start inside inline HTML, such as a comment in the middle of a paragraph.

A line such as `` ```ts sample ``` `` is a failed opening too. On the page, it appears as inline code, but the author may have meant an example. A line that starts with `` ```ts``` `` is not a failed opening, because a backtick comes right after the language.

Do not try to recover an example after a failed opening. Report the failed opening, and then report what micromark finds after it. For the first page in the trial, that is a fence with no language, which Snoot passes over.

## Input domain

- `readFences` takes any string. `decideFence` takes any fence or failed opening that its types allow, including one that `readFences` would never return. Both functions return a value for every input and never throw.
- Offsets count UTF-16 units from the start of the page. A byte order mark counts as one unit.
- The words line, list, quote, and fence have their CommonMark meanings.
- A fence inside an HTML comment or inside indented code is not a fence in CommonMark. Do not report it as a fence or as a failed opening, because a reader of the page does not see it as an example.
- MDX is not part of this task. M1h covers it.

## Rulings

1. Owner: the languages, the four modes, the marker, and the rule that `ignore` needs a reason. (VISION.md)
2. Owner, 2026-12-29: `name="..."` beside the marker is the title.
3. Owner, 2026-12-29: Snoot fails the run when it cannot accept an opening line. `decideFence` returns the refusal. The command that we build in M1g fails the run.
4. Owner, 2026-12-29: use micromark. Only `src/format` may import it.
5. Coordinator, 2026-12-29: match words exactly. Pass over a fence whose language is `TS`, and give `TS` as its language.
6. Coordinator, 2026-12-29: report all the problems of a line together, so that an author can fix them at once.
7. Coordinator, 2026-12-29: refuse the marker beside a mode. The marker stands for an ordinary example.
8. Owner, 2026-12-29: do not recover an example that micromark misses because of a failed opening. The run fails, and Snoot finds the example after the author fixes the line.
9. Coordinator, 2026-12-29: the rules for quotes, repeated words, and the number of problems, as the section on the opening line gives them.
10. Owner, 2026-12-29: refuse a line such as `` ```ts sample ``` ``. An author who wants inline code can use single backticks.
11. Coordinator, 2026-12-29: a fence of tildes can be a failed opening, and a line inside inline HTML cannot.
12. Coordinator, 2026-12-29: record the spaces that come from a tab, and use the first name that is not blank as the title of a refusal.
13. Owner, 2026-12-30: a fence that nobody closed has no content lines. We found three bugs in the code that read the content of such a fence, and no other code used that content.

## Tests

Write a test for each row. Compare the whole result with a value written in the test, including every problem and every offset. The test must fail for the wrong program in its row.

These rows test `readFences`:

| Page | Wrong program |
| --- | --- |
| An emoji before a fence, once with LF and once with CRLF | Counts characters, or counts each CRLF as one |
| A line ending that is a lone CR | Splits only at LF |
| A byte order mark before a `ts` fence | Uses the offsets from micromark unchanged |
| A blank line between two content lines | Drops blank lines |
| A fence of four backticks with a line of three backticks inside | Closes at the inner line |
| A fence on the line of a list marker, and one on a later line of the item | Finds one of the two |
| A fence in a nested list, and one in a quote with a blank line in it | Reads only fences at the left edge |
| A content line that starts with a tab, in a fence indented by two spaces | Loses the two spaces, or adds them to the text |
| A content line that starts with two tabs, in the same fence | Counts spaces for the second tab |
| A line with only spaces as the last line of an indented fence that is never closed | Records content lines for the fence |
| A NUL in a content line | Returns the character that micromark puts in its place |
| A quote that ends before its fence is closed, and then a `js` fence | Continues the first fence into the second |
| A closing line at the end of the page, with no line ending | Says that nobody closed the fence |
| An opening line at the end of the page | Says that the author closed the fence |
| A fence of backticks with a line of tildes, and a line of backticks with a word after them | Closes at one of those lines |
| `reason=" a  b "` | Splits at the spaces, or trims the value |
| A reason whose quote is not closed, and then a mode | Takes the rest of the line as the reason |
| `` ```t&#115; `` | Decodes the language to `ts` |
| `name="a\*b"` | Applies the Markdown escape |
| An opening line with a backtick in it, the line that the author meant to close the fence, and another `ts` example | Reports only the fence that the closing line opened, or recovers the second example |
| The same opening line in a list inside a quote | Looks only at the left edge |
| The same opening line on the second line of a paragraph | Looks only at the first line |
| The same opening line above `---` | Looks only in paragraphs |
| The same opening line above `===` | Knows only one of the two underlines |
| A `ts` fence indented too far in a list | Looks for a second backtick |
| A `typescript` fence of tildes indented too far in a list | Looks only for backticks |
| Four backticks, a space, and `typescript` at the end of a line, indented too far in a list | Expects three backticks, or no space |
| `` ```ts sample ``` `` alone on a line | Accepts it as inline code |
| A failed opening inside an HTML comment that starts in the middle of a paragraph | Looks at every line of a paragraph |
| A line that starts with `` ```ts``` `` and goes on as text | Reports every line that starts with those letters |
| A `tsx` opening line with a backtick later | Compares only the first two letters |
| A failed opening as a content line of a fence of tildes | Searches every line of the page |
| A fence of tildes with a backtick inside a quoted name | Applies the rule for backticks to tildes |
| A fence in an HTML comment, one in indented code, and then an ordinary fence | Searches the lines of the page |

These rows test `decideFence`:

| Fence | Wrong program |
| --- | --- |
| No mode, `no_run`, `compile_fail`, and `should_throw`, for both languages | Refuses everything, or knows one language |
| `ignore` with a reason | Refuses every `ignore`, or drops the reason |
| The marker alone, and the marker with a name | Refuses the marker, or drops the title |
| `tsx`, `TS`, and no language, each closed | Changes the case, or gives all three the same language |
| `js` with words that a `ts` fence could not have | Checks the words before the language |
| `js`, never closed | Refuses it, or does not say that nobody closed it |
| Two different modes, in both orders | Takes the first, or the last |
| Two markers and then two modes, and two modes and then two markers | Reports `MarkerWithMode` for each pair, or at the last word |
| Three different modes, and then the first again | Reports one problem for the whole line |
| `ignore` with a reason beside the marker, in both orders | Ignores the marker |
| Two reasons with different values, and two names with different values | Compares the values |
| A blank name and then a good one, and the reverse | Takes the title from the wrong name, or misses `EmptyName` |
| A good name with no marker | Drops the title from the refusal |
| A blank reason and then a good one | Takes the last reason |
| `ignore` with no reason, with `reason=""`, and with a reason of one tab | Checks only that the word is there |
| A reason with no mode, and one with `no_run` | Checks only fences that have a mode |
| A blank name with no marker | Reports one of the two problems, or reverses them |
| An unknown word, and a good name beside the marker | Drops the title from the refusal |
| An unknown word in a `ts` fence that is never closed | Stops at the first problem |
| Two unknown words | Reports one problem for both |

Write a case for every row of the table of problems too, in which that problem is the only one. Put the cases in one list with an entry for each problem, and let the compiler reject the list if a problem is missing. The wrong program for each case is one that never reports the problem.

Add two properties:

- For any text, `readFences` returns a value. For any fence or failed opening, `decideFence` returns a value. Show that the test can fail with a version of each function that throws.
- Build a page from parts whose answers are known: a paragraph, a failed opening in a paragraph of its own, and fences in a list, in a quote, and at the left edge. Include fences that Snoot selects, passes over, and refuses, and start some pages with a byte order mark. In a closed fence, expect one content line for each line of the page between the opening line and the closing line. While building, record every offset, word, content line, and decision. The results must equal the record. Put a blank line, `<!-- -->` at the left edge, and another blank line between the parts, as the trial does, so that no part can become the content of another. Fail the test if the pages did not include each of the three decisions, an emoji, and a CRLF. Do not compute the record with `readFences` or micromark, and do not compare a text with the page at the offset that came with it. The first version of our trial compared texts in that way, and would have passed with any offsets.

`@effect/vitest` can generate the input, so no new package is needed.

## Rules

- Load decision-core-architecture, effect-v4, readable-functional-code, exact-and-total, and test-first before writing. They are in `.claude/skills`. Read those files, and do not change them.
- Do not add a package. Do not edit `tools`, `.claude`, `eslint.config.js`, `eslint.layers.json`, a lockfile, or another document.
- Take the mode words from `FenceMode` in `src/domain/fence-mode.ts`. Lint refuses a mode word anywhere else, in tests too, unless the word is part of a longer string.
- Tests in `test/format` cannot import `src/features`. Put a test that uses both functions in `test/program`.
- A source or test file has at most 250 lines. In `src`, a function has at most 30 lines, a depth of 3, and a complexity of 8. Every export needs TSDoc.
- In `src`, lint refuses loops and recursion. It also refuses `let`, any change to an array or object, and strings joined with `+`. A number other than 0 or 1 needs a named constant.
- Lint refuses `try` and `throw` everywhere, in tests too. In `src/domain`, `src/features`, and `src/format`, it also refuses JavaScript's own array and string methods. Use the modules of `effect` that `tools/gates/core-imports.rule.js` lists. Code in these folders cannot use the types of Node or the browser.
- The lint tests copy `src` and then write their own files into the copy. Do not use a path that `tools/gates/lint.test.ts` or `tools/gates/layer-cases.ts` writes, such as `src/format/parser.ts`, or `target.ts` in any layer.
- Do not loosen a check or an existing test. If a gate rejects correct code, stop. Report the rule and the line.

## Before the session opens

The coordinator does these first:

1. Run `bun run setup` and `bun run verify` in the Tarlatan worktree.
2. Find out what the implementer's sandbox allows. Some of the existing tests write to a temporary folder and start other processes. Tell the implementer which tests cannot run there.
3. Check that the sandbox lets the implementer read `.claude/skills`.
4. Check that `bun run test` can run a new test file in that sandbox and show a failed assertion. Vitest may write a temporary file in `node_modules` before any test starts, so a writable temporary folder may not be enough. If the new test cannot run there, do not open the session. The implementer has to see each new test fail before writing the code, and nobody can do that step later.

## Done when

- The implementer has written each test before the code that it tests. Begin with functions that compile and return a wrong value, so that a new test fails on its assertion and not on a missing module.
- The implementer has run `bun run verify`. The implementer may also run `bun run check` and `bun run test`, exactly as written and with no arguments. If the sandbox refuses a part of these, the implementer lists that part in the handoff, and the coordinator runs it.
- The handoff lists the test for each row of the three tables, and the message that the test gave when it failed. For each row, the implementer has also tried the wrong program in the last column, or says why the first failure already shows that the test would catch the wrong program.
- The coordinator has run `bun run verify` on the result, and every check and test passed.
