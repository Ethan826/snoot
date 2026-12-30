# M1a2: report the examples that Snoot loses after a mistake in Markdown

This is a draft. Ethan Kent, the owner of Snoot, has approved the three rules in it, and has not approved it for implementation.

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
- No later content line closes it. A line closes it if, after any indentation, and any list or quote markers, the line has only the same character, at least as many times, and then perhaps spaces or tabs.

The last condition keeps correct pages. An author can show a documentation comment in a `ts` fence, with the content lines ` * ```ts `, ` * add(1, 2)`, and ` * ``` `. The inner fence is complete, so the author forgot nothing. When the author did forget to close the outer fence, the closing line of the example is the closing line of the outer fence, and is not in the content.

### Rule 2: an example in HTML

Refuse an opening line of a TypeScript fence in an HTML block, unless the line is in one of these parts of the page, and the part has its end:

- an HTML comment, from `<!--` to `-->`, that starts the block or is inside it
- a block that starts with the tag `pre`, `script`, `style`, or `textarea`, in upper or lower case, up to the closing tag that ends the block under CommonMark
- a block that starts with `<?` or `<!`

The name of the tag ends at a space, a tab, `>`, or the end of the line, so `<preview>` is an ordinary tag. If the end is missing, CommonMark takes the rest of the page as HTML. The author has then lost every later example, so refuse each opening line in the block. A `<pre>` inside another tag, such as `<div>`, is not an exception.

### Rule 3: an unclosed fence

Refuse every unclosed fence, in any language or none.

## What to change

1. In `src/domain`, add the offsets of the hidden opening lines to the type of a closed fence. Each offset is that of the first backtick or tilde of the line. `decideFence` uses these offsets.
2. In `src/format`, `readFences` finds the hidden opening lines, and returns a failed opening for each line to refuse under rule 2.
3. In `src/domain`, add the problem `HidesExample` after `NeverClosed` in the order of the problems. Remove `isClosed` from the type of a passed-over fence. Under rule 3, Snoot passes over only closed fences, so the field is not needed.
4. In `src/features`, `decideFence` follows this table:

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

- A complete example inside a longer fence, or inside a fence of the other character, when the outer fence is closed. This is correct Markdown when the author means to show the example as text. The report has the outer fence.
- A complete example in a quote or a list, inside a closed fence that the author forgot to close. Snoot cannot tell it from an example that the author means to show as text.
- An opening line in one of the parts that rule 2 leaves out. `<pre>` around a fence is one of them.
- An opening line inside an unclosed fence. The report has the outer fence, which is refused.
- An opening line after other text on the same line, such as `` <div>```ts ``.
- A `ts` fence in indented code. A reader sees it as text.
- An opening line in the title of a link definition that has several lines.

## Rulings

1. Owner, 2026-12-30: the three rules. They include the condition in rule 1 that no later line closes the inner fence, and the refusal in rule 2 of the lines in a comment or a `<pre>` that never ends.
2. Owner, 2026-12-29: do not recover an example after a failed opening. The same applies to a hidden example.
3. Coordinator, 2026-12-30: report each hidden opening line, so that an author can find it.

## Tests

Write a test for each row. Compare the whole result with a value written in the test, including every offset. The test must fail for the wrong program in its row.

These rows test `readFences`:

| Page | Wrong program |
| --- | --- |
| A `js` fence that the author forgot to close, a blank line, and a `ts` example, with LF and with CRLF | Records no hidden opening line in the closed fence |
| The same page with a byte order mark | Gives an offset that is one too small |
| The same page with a `ts` fence in place of the `js` fence | Looks only in fences of other languages |
| A closed fence with two hidden opening lines | Records only the first |
| A fence of four backticks around a `ts` fence of three | Records the inner line |
| A fence of three backticks with a `ts` opening line of four | Wants the same number |
| A fence of tildes around a `ts` fence of backticks, and the reverse | Ignores the character |
| A `js` fence that the author forgot to close, and then a `ts` example in a list | Looks only after indentation |
| A closed `ts` fence that shows a documentation comment with a whole `ts` example in it | Refuses the outer fence |
| A closed `md` fence that shows a whole `ts` example in a quote, and one that is indented by four spaces | Refuses the outer fence |
| A closed `md` fence with the content line `` ```ts sample ``` `` | Refuses the outer fence |
| A closed fence with a content line that opens a `tsx` fence | Compares only the first two letters |
| `<details>` right before a `ts` fence, in a page, in a quote, and in a list | Reports nothing, or looks only at the left edge |
| The same with a blank line after `<details>` | Refuses a correct fence |
| `<details>` right before a `ts` fence that has a blank line in it | Reports only the fence that the closing line opens |
| A `ts` opening line in an HTML comment, and in a comment inside `<div>` | Refuses a line that no reader sees |
| A comment that ends inside `<div>`, and then a `ts` opening line | Leaves out every line after `<!--` |
| A comment with no `-->`, a blank line, and two `ts` examples | Reports nothing |
| A `ts` opening line in a block that starts with `<pre>`, `<PRE class="x">`, `<script>`, `<style>`, `<textarea>`, `<?php`, and `<!X` | Refuses every HTML block |
| `<pre>` with no `</pre>`, a blank line, and a `ts` example | Reports nothing |
| `</pre>` alone on a line right before a `ts` fence | Leaves out every block that names the tag |
| `<preview>` and `<style-guide>`, each right before a `ts` fence | Compares only the first letters of the tag |

These rows test `decideFence`:

| Fence | Wrong program |
| --- | --- |
| Unclosed: `js`, no language, and `js` with a `name` | Passes over it, or gives it a title |
| Unclosed: `ts` with an unknown word | Reports one of the two problems |
| Closed `js` with two hidden opening lines | Reports one problem, or puts it at the start of the fence |
| Closed `ts` with an unknown word, a name, and a hidden opening line | Drops a problem or the title, or gives the wrong order |
| Closed `js` with no hidden opening line | Refuses it |

Add `HidesExample` to the list that has a case for each problem.

Add two properties:

- Build a page from parts, as in `test/program/page-plan.ts`, and record the result of each part while building. Add a part that is a `js` fence with no closing line, a blank line, and a `ts` example. Its result is one closed `js` fence, refused with `HidesExample` at the opening line of the example. At the end of some pages, add an HTML tag right before a `ts` example. Its result is a failed opening and then an unclosed fence, which starts at the last line of the example. The results must equal the record. Do not use `readFences` or micromark to compute it.
- For any text, `readFences` returns a value. For any fence or failed opening, `decideFence` returns a value.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) apply here. Change the expected value of an existing test only if one of the three rules requires another value, and keep the page of the test. List each changed test in the handoff.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tables and properties here.
- The coordinator has run the finished code on the same Markdown files. Every opening line of a TypeScript fence in them has a decision or a problem at its offset, or is on the list under "What Snoot still does not report". The coordinator counts the lines of each kind on the list. The coordinator also reads each new refusal, and reports whether the author of the page made a mistake there.
