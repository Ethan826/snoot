# M1a2: report the examples that Snoot loses after a mistake in Markdown

Ethan Kent, the owner of Snoot, approved this task for implementation on 2026-12-30.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Problem

Snoot must never lose an example without a report. The code from [M1a](m1a-find-fences.md) finds the fences that CommonMark defines. After three mistakes of an author, a TypeScript example is not one of those fences, and the code does not report it:

- An author forgets to close a `js` fence, and a `ts` example comes after it. The closing line of the example closes the `js` fence. Snoot reads one closed `js` fence and passes over it.
- An author writes `<details>` on one line and the opening line of a `ts` fence on the next line. Under CommonMark, the opening line is HTML, because there is no blank line between the two. Snoot reports nothing.
- An author forgets to close a `js` fence of backticks, and an example in a fence of tildes comes after it. Snoot passes over the `js` fence and records that the fence was not closed. The report does not mention the example.

On 2026-12-30, the coordinator searched 7,057 Markdown files on one computer. They had about 2,700 TypeScript fences. Eight more opening lines were lost inside another fence, and six in HTML.

In this document, a fence is unclosed if CommonMark finds no closing line for it. An author can forget to close a fence that is not unclosed, because CommonMark uses the closing line of a later example.

## The rules

Where these rules and M1a differ, follow these rules.

An opening line of a TypeScript fence has the form that M1a gives for a failed opening: after any indentation, and any list or quote markers, it has three or more backticks or tildes, then perhaps spaces or tabs, then `ts` or `typescript`, and then a space, a tab, or the end of the line.

### Rule 1: an example inside another fence

Refuse a closed fence, in any language or none, if its content has a hidden opening line. A content line is a hidden opening line if all of these are true:

- It is an opening line of a TypeScript fence.
- It uses the same character as the outer fence, a backtick or a tilde, and the number of those characters is the same or larger.
- If the character is a backtick, the line has no other backtick after the first group. CommonMark does not open a fence at a line that has one.
- No later content line closes it. A line closes it if it has only the same character, at least as many times, after its indentation and markers, and then perhaps spaces or tabs. The text before the backticks or tildes must also match that of the opening line. Leave out spaces and tabs, and compare the two texts. They match if they are the same, or if they are the same without the list markers of the opening line.

The last condition keeps correct pages. An author can show a documentation comment in a `ts` fence, with the content lines ` * ```ts `, ` * add(1, 2)`, and ` * ``` `. Both lines have `*` before the backticks, so the inner fence is complete, and the author forgot nothing. The rule compares only the text, so it does not matter that Markdown would read this `*` as a list marker. When the author did forget to close the outer fence, the closing line of the example is the closing line of the outer fence, and is not in the content.

### Rule 2: an example in HTML

Refuse an opening line of a TypeScript fence in an HTML block, with two exceptions. Decide both from the text of that one block, and do not look at the page after it.

The first exception is a block of one of these kinds, if its last line has the end that CommonMark requires for the kind:

| Start of the block | End |
| --- | --- |
| `<pre`, `<script`, `<style`, or `<textarea`, in upper or lower case, and then a space, a tab, `>`, or the end of the line | `</pre>`, `</script>`, `</style>`, or `</textarea>`, in upper or lower case. Any of the four ends any of the blocks |
| `<!--` | `-->` |
| `<?` | `?>` |
| `<![CDATA[` | `]]>` |
| `<!` and a letter | `>` |

The second exception is a comment inside a block of any other kind. The line is in a comment if the last `<!--` before the line has no `-->` between it and the line, and the block has a `-->` after the line. Do not treat `<!--` in the value of an attribute differently.

If a block of a kind in the table does not have its end, the author has lost every example in the rest of the page, or in the rest of the quote or list. Refuse each opening line in the block. A `<pre>` inside another tag, such as `<div>`, is not an exception.

### Rule 3: an unclosed fence

Refuse every unclosed fence, in any language or none.

## What to change

1. In `src/domain`, add the offsets of the hidden opening lines to the type of a closed fence. Each offset is that of the first backtick or tilde of the line. `decideFence` uses these offsets.
2. In `src/format`, `readFences` finds the hidden opening lines, and returns a failed opening for each line to refuse under rule 2.
3. In `src/domain`, add the problem `HidesExample` after `NeverClosed` in the order of the problems. Remove `isClosed` from the type of a passed-over fence. Under rule 3, Snoot passes over only closed fences, so the field is not needed.
4. In `src/features`, `decideFence` follows this table. The offsets of the hidden opening lines are in the order of the page. If a caller passes them in another order, or passes one twice, sort the problems by offset as M1a does, and keep both:

| Fence | Decision |
| --- | --- |
| Unclosed, `ts` or `typescript` | Refused, with `NeverClosed` and every problem of its opening line, as now |
| Unclosed, any other language or none | Refused, with `NeverClosed` only, and no title |
| Closed, with hidden opening lines, `ts` or `typescript` | Refused, with every problem of its opening line, and one `HidesExample` at the offset of each line |
| Closed, with hidden opening lines, any other language or none | Refused, with one `HidesExample` at the offset of each line, and no title |
| Closed, with no hidden opening line | As now |
| A failed opening | Refused, with `NotOpened`, as now |

Do not try to recover the hidden example. The run fails, and Snoot finds the example after the author fixes the page.

## What Snoot still does not report

- An opening line inside a longer closed fence, or inside a closed fence of the other character. This is correct Markdown when the author means to show the line as text. The report has the outer fence.
- An opening line with another backtick later in the line, inside a closed fence.
- A complete example in a quote or a list, inside a closed fence that the author forgot to close. Snoot cannot tell it from an example that the author means to show as text.
- An opening line in one of the two exceptions of rule 2. A `<pre>` block around a fence is one of them.
- An opening line inside an unclosed fence. The report has the outer fence, which is refused.
- An opening line after other text on the same line, such as `` <div>```ts ``.
- A `ts` fence in indented code. A reader sees it as text.
- An opening line in the title of a link definition that has several lines.

## Rulings

1. Owner, 2026-12-30: the three rules. They include the condition in rule 1 that no later line closes the inner fence, and the refusal in rule 2 of the lines in a comment or a `<pre>` that never ends.
2. Owner, 2026-12-29: do not recover an example after a failed opening. The same applies to a hidden example.
3. Coordinator, 2026-12-30: report each hidden opening line, so that an author can find it.
4. Coordinator, 2026-12-30: decide rule 2 inside one HTML block, and compare the text before the marks in rule 1.
5. Owner, 2026-12-30: a refused fence is in the count of refusals and not in the count of fences that Snoot did not select. M1g builds the counts.

## Tests

Write a test for each row. Compare the whole result with a value written in the test, including every offset. The test must fail for the wrong program in its row.

These rows test `readFences`:

| Page | Wrong program |
| --- | --- |
| A `js` fence that the author forgot to close, a blank line, and a `ts` example, with LF and with CRLF | Records no hidden opening line in the closed fence |
| The same page with a byte order mark, and with a lone CR at the end of each line | Gives an offset that is one too small, or finds one line |
| The same page with a `ts` fence in place of the `js` fence | Looks only in fences of other languages |
| A closed fence with two hidden opening lines | Records only the first |
| A fence of four backticks with a `ts` opening line of three and no line that closes it | Records the inner line |
| A fence of three backticks with a `ts` opening line of four | Wants the same number |
| A fence of tildes with a `ts` opening line of backticks and no line that closes it, and the reverse | Ignores the character |
| A fence of tildes with the content line `~~~typescript a`, a backtick, and `b` | Looks only for backticks, or applies the rule for a later backtick to tildes |
| A `js` fence that the author forgot to close, and then a `ts` example in a list | Looks only after indentation |
| A closed `ts` fence that shows a documentation comment with a whole `ts` example in it, and the same without the closing line of the inner example | Records a line in both, or in neither |
| The same two pages for a closed `md` fence that shows an example in a quote, after `10.` in a list, and indented by four spaces | Records a line in both, or in neither |
| A hidden opening line, followed by three lines that do not close it: two backticks, three tildes, three backticks with a word | Takes one of them for the closing line |
| A quoted opening line, and then `` - ``` `` | Compares only the backticks |
| A closed `md` fence with the content line `` ```ts sample ``` `` | Refuses the outer fence |
| A closed fence with a content line that opens a `tsx` fence | Compares only the first two letters |
| `<details>` right before a `ts` fence, in a page, in a quote, and in a list | Reports nothing, or looks only at the left edge |
| The same with a blank line after `<details>` | Refuses a correct fence |
| `<details>` right before a `ts` fence that has a blank line in it | Reports only the fence that the closing line opens |
| A `ts` opening line in an HTML comment, and in a comment inside `<div>` | Refuses a line that no reader sees |
| In one `<div>` block, a comment with a `ts` opening line in it, and another opening line after the comment | Leaves out every line after `<!--`, or refuses both |
| A quote with `<!--` and a `ts` opening line, and `-->` after the quote | Looks for the end outside the block |
| `<div>`, `<!--`, a `ts` opening line, a blank line, and `-->` | Looks for the end outside the block |
| A comment with no `-->`, a blank line, and two `ts` examples | Reports nothing, or only the first |
| A `ts` opening line in a block of each kind in the table of rule 2, with its end, and also `<PRE class="x">`, and `<pre>` that ends at `</script>` | Refuses every HTML block, or wants the same tag at the end |
| The same blocks without their ends, a blank line, and a `ts` example | Reports nothing |
| `<div>`, `<pre>`, a `ts` opening line, and `</pre>` | Leaves out the line |
| `</pre>` alone on a line right before a `ts` fence | Leaves out every block with that tag in it |
| `<preview>` and `<style-guide>`, each right before a `ts` fence | Compares only the first letters of the tag |

These rows test `decideFence`:

| Fence | Wrong program |
| --- | --- |
| Unclosed: `js`, no language, and `js` with a `name` | Passes over it, or gives it a title |
| Unclosed: `ts` with an unknown word | Reports one of the two problems |
| Closed `js` with two hidden opening lines, an unknown word, and a name | Reports one problem, puts it at the start of the fence, or judges the opening line |
| Closed, with no language and a hidden opening line | Passes over it |
| Closed `typescript` with the marker, a name, and a hidden opening line | Selects it, or drops the title |
| Closed `js` with the same offsets in another order, and with one offset twice | Keeps the order of the caller, or drops one |
| Closed `ts` with an unknown word, a name, and a hidden opening line | Drops a problem or the title, or gives the wrong order |
| Closed `js` with no hidden opening line | Refuses it |

Add `HidesExample` to the list that has a case for each problem.

Add two properties:

- Build a page from parts, as in `test/program/page-plan.ts`, and record the result of each part while building. Add a part that is a `js` fence with no closing line, a blank line, and a `ts` example. Its result is one closed `js` fence, refused with `HidesExample` at the opening line of the example. At the end of some pages, add `<details>` on the line right before a `ts` example that has a blank line in its content. Its result is a failed opening and then an unclosed fence, which starts at the last line of the example. Fail the test if the pages did not include both new parts. The results must equal the record. Do not use `readFences` or micromark to compute it.
- For any text, `readFences` returns a value. For any fence or failed opening, `decideFence` returns a value. Extend the generators so that they often reach both new kinds of result.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) apply here. Change the expected value of an existing test only if one of the three rules requires another value, and keep the page of the test. List each changed test in the handoff. These parts of the present code need a change:

- the opening line with a backtick in `test/format/read-fences-failed.test.ts`, whose second fence now has a hidden opening line
- the unclosed `js` fence in `test/features/decide-fence.test.ts`
- the helpers in `test/domain`, the two page plans in `test/program`, and the closed sample of the test with an empty slot
- the documentation comments of `decideFence` and of the types

`test/program/page-plan.ts` has 227 lines, and the limit is 250. Put new parts in a new file.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tables and properties here.
- The coordinator has run the finished code on the same Markdown files. A separate script finds every opening line of a TypeScript fence without using `src`, and saves the list of files with their hashes. For each line, the script reports the first of these that is true: a decision at its offset, a problem at its offset, or the first entry that fits under "What Snoot still does not report". No line is left over. The coordinator also reads each new refusal, and reports whether the author of the page made a mistake there.
- The coordinator has asked the owner to accept a sentence for VISION.md, because an unclosed `sh` fence now fails the run, and VISION.md says to leave shell sessions alone.
