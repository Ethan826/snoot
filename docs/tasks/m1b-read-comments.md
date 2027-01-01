# M1b: find the examples in a documentation comment

Ethan Kent, the owner of Snoot, approved this task for implementation on 2026-12-30.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## What M1b4 replaced

On 2027-01-01, [M1b4](m1b4-tsdoc-tags.md) replaced some of the rules on this page. Snoot now reads a comment as TSDoc does. Follow M1b4 for these parts:

- where a tag counts, and where a part of the comment starts and ends
- which fences Snoot finds, and how it reads a fence that TSDoc finds
- rulings 7, 10, and 12, and the limit in ruling 11
- what happens if TSDoc's parser throws
- the results of the tests that M1b4 lists

The rules for lines, titles, and decisions on this page still hold, with one more error, `TagNotSeen`.

## Where this fits

[M1a](m1a-find-fences.md) lists the tasks of milestone 1, and its code finds the fences of a Markdown page. [M1a2](m1a2-lost-examples.md) corrects that code, and comes before this task. The code of this task finds the fences of one documentation comment. In M1e, we will write the code that finds the comments in a TypeScript file and calls `readComment`.

## Problem

In a comment, an author writes an example under the tag `@example`, and can write a title after the tag. Snoot checks the TypeScript fences under that tag. It counts every other fence and does not check it.

The worst failure is an example that Snoot leaves out of the report. The coordinator tried 20 difficult comments with TSDoc 0.17.1, the parser that Microsoft publishes, and saw three ways to lose an example:

- A fence before the tag is never closed. The tag is then part of the content of that fence.
- An HTML block such as `<p>` comes before the tag, with no blank line between them. micromark reads the fence after the tag as part of the HTML, although TSDoc finds the fence.
- The author writes the fence on the line of the tag, as in ` * @example ```ts `. TSDoc reads the opening line as text.

## What to build

1. In `src/domain`, the type of one result: a fence or a failed opening, and whether it is in an example. An example may have a title.
2. In `src/format`, `readComment`. It takes the text of one comment, from `/**` to `*/`, with its offset in the file. It returns what it read, in the order of the comment.
3. In `src/features`, `decideCommentFence`. It takes one result of `readComment` and returns a decision.

Use `readFences` and `decideFence` from M1a. Do not write a second reader of Markdown.

In the code of M1a, only an example with no mode has a title, because a name needs the marker. In a comment, an example with any mode can have a title. Move the title in `src/domain/decision.ts` from the ordinary example to the selected fence. This is the only change to the types of M1a. A fence that Snoot passes over still has no title.

These parts of the result have a use. In M1g, the report shows the offset and the title, and `--only` selects by the title. In M1c, the code builds the TypeScript and its map from the text, the offset, and the spaces of each content line. The prefixes that this task removes are the characters of the file between one content line and the next, so M1c does not need them in the result. Do not add a part that no later task uses. M1g also gives the advice about `*/` inside an example. This task returns only `NeverClosed` there.

## The lines of a comment

A line ends at LF, CRLF, or a lone CR, as in M1a. Remove the parts of the comment that are not Markdown, by the rules of TSDoc:

- Leave out `/**`, and one space after it. Leave out `*/`.
- On each later line, leave out the whitespace at the start, then one `*`, and then one space. Whitespace is every character that `\s` matches in JavaScript, such as a nonbreaking space. If the line has no `*`, keep the whole line. In a comment without stars, the `*` of a Markdown list is then lost, as in TSDoc.

Every offset in the result is a position in the file. An offset that `readFences` returns is a position in the text without those parts, so convert it.

## The blocks of a comment

A block tag divides the comment into parts. TSDoc has these block tags: `@decorator`, `@defaultValue`, `@deprecated`, `@example`, `@param`, `@privateRemarks`, `@remarks`, `@returns`, `@see`, `@throws`, and `@typeParam`. Upper and lower case are the same.

- A tag starts at the start of a line or after a space or a tab. A space, a tab, or the end of the line follows its name.
- A tag inside a fence, or on the opening line of a fence, is not a tag. If a fence is unclosed, no tag after it counts, even after the end of the quote or list that the fence is in. Snoot refuses that fence, so the run fails.
- A tag in inline code is not a tag. A tag is in inline code if its line has an odd number of backticks before the tag, and at least one after it.
- A tag does not count if its line starts with three or more backticks, no other backtick comes between them and the tag, and a backtick follows the tag, as in ```` ```` @param `x` ````. Spaces, tabs, or the markers of quotes and lists can come before the first backticks. Such a line opens no fence in CommonMark. Decide this from the line alone, even inside a fence or HTML.
- A tag in an HTML comment counts as it does anywhere else. [M1b2](m1b2-html-comments.md) replaced the first rule, by which it did not count.
- An example ends at the next block tag. Other tags, such as `@public` or a tag that TSDoc does not know, do not end it.
- The title is the text after the tag, up to the end of the line or the next block tag on the same line, without the spaces and tabs around it. If nothing is left, the example has no title. If the rest of the line starts with an opening line of a TypeScript fence, the example has no title, and Snoot refuses the line. Other text is a title, even if backticks follow it or if it is the opening line of another language.

A part starts at the `@` of its tag and ends before the `@` of the next block tag, or at the end of the comment. The first part starts at the beginning of the comment and has no tag. Read each part with `readFences` as a page of its own. A list or an HTML block then ends at the next block tag, so that Markdown before a tag does not change how the fences after it are read.

To decide whether a tag is inside a fence, read the text from the start of the part up to the tag with `readFences`. The tag does not count if any fence of that text is unclosed. The result of `readFences` needs no change for this.

The work must grow in step with the length of the comment. When a tag is inside a fence, do not read again up to each later tag. Read twice as much text as before, until the fence is closed or the comment ends, and then go on after the fence. The number of characters that `readFences` reads is at most twenty times the length of the comment. The limit is there to find work that grows faster than the comment. For the worst comment that we found, `readFences` reads 14.3 times the length, and the number stays the same for a longer comment of that kind. Twenty leaves room above it.

## The decision

| What Snoot read | Decision |
| --- | --- |
| A closed fence in an example | The decision of `decideFence`, with a title if it is selected or refused |
| A closed fence outside an example, in which no TypeScript opening line is hidden | Passed over, with its language, even if its opening line has problems |
| A closed fence outside an example, in which a TypeScript opening line is hidden | Refused, with one `HidesExample` for each hidden line, in the order of M1a2, and no other problem |
| A `ts` fence in an example that nobody closed | Refused, with `NeverClosed` and every problem of its opening line |
| Any other fence that nobody closed | Refused, with `NeverClosed` only |
| A failed opening, anywhere in the comment | Refused, with `NotOpened` |
| `@example`, then spaces or tabs, and then an opening line of a TypeScript fence on the same line | Refused, with `NotOpened`, at the first backtick or tilde |

The title of a selected or refused fence is the first name on its opening line that is not blank. Otherwise it is the title of its example. Read a name only from the opening line of a TypeScript fence, `ts` or `typescript`. A failed opening in an example, and an unclosed fence of another language in an example, have the title of the example. The refusal of an opening line on the line of the tag has no title. A fence outside an example has a title only if it is refused and has a name.

When the opening line is on the line of the tag, the line that the author meant to close the fence opens another one. That fence is often unclosed, or has a hidden opening line, and is then refused too. Report each refusal.

## Input domain

- `readComment` takes any text, and any offset that the schema `Offset` accepts. The offset and the length of the text add up to a safe integer. M1e gets both from a file, so no other value can occur.
- `readComment` returns `Option.none()` if the text is not one whole documentation comment: `/**`, then text that does not start with `/` and does not contain `*/`, and then `*/`. So `/**/` is not one, and neither is `/**/ x */`. The comment `/***/` is one, and it is empty.
- TypeScript ends a comment at the first `*/`, even inside an example. The text that M1e passes then stops inside the fence, so nobody closed the fence, and Snoot refuses it.
- The tag `@examples` does not start an example, and does not end one.
- Snoot does not read `tsdoc.json` in this task, so a block tag that a project defines does not end an example.

## Rulings

1. Owner, 2026-12-29: select only the fences of an `@example` block. Snoot counts the others.
2. Owner, 2026-12-29: do not recover an example that micromark misses because of a failed opening.
3. Owner, 2026-12-30: a fence that nobody closed has no content lines.
4. Owner, 2026-12-30: refuse every fence that nobody closed, in any language, in a comment and on a Markdown page.
5. Owner, 2026-12-30: refuse a TypeScript fence that starts on the line of the tag.
6. Owner, 2026-12-30: use the name on the opening line, and not the title of the example, if there are both.
7. Coordinator, 2026-12-30: follow CommonMark for fences. TSDoc does not read a fence of tildes, a fence of four backticks, or an indented fence, and it reads a fence right after an HTML tag, which Snoot refuses.
8. Coordinator, 2026-12-30: a tag that is not one of TSDoc's block tags does not end an example, so Snoot checks more fences. TSDoc does the same.
9. Owner, 2026-12-30: a tag in an HTML comment counts, as in TSDoc. This replaces the first ruling 9, by which it did not count. [M1b2](m1b2-html-comments.md) gives the reason.

We added these rulings while Claude wrote the code:

10. Owner, 2026-12-30: a tag does not count if its line starts with three or more backticks, no other backtick comes between them and the tag, and a backtick follows the tag. TSDoc finds a tag there after some numbers of backticks, such as three, and not after others. [REVIEW.md](../../REVIEW.md#a-tag-after-backticks) has the results. On 2026-12-31, the owner decided that a later task reports an error for `@example` on such a line outside a fence. Without this rule, Snoot reads the comment again for each such line.
11. Owner, 2026-12-30: `readFences` may read twenty times the length of the comment. The limit was ten. The tests keep ten for the comments that they have.
12. Coordinator, 2026-12-30: no tag counts after an unclosed fence in the same part, even if a later fence is closed.
13. Owner, 2026-12-31, and first the coordinator: the opening line on the line of the tag can have the markers of quotes and lists before its backticks or tildes, as in `` @example > ```ts ``. Snoot refuses it, and does not take it as a title.

## Tests

Write a test for each row. Compare the whole result with a value written in the test, including every offset in the file. The test must fail for the wrong program in its row.

These rows test `readComment`. Put the comment after some other text in the file, so that its offset is not zero.

| Comment | Wrong program |
| --- | --- |
| An example with a title and a fence, with LF, and with CRLF | Gives offsets in the text without the stars |
| The same example, indented as in a class | Expects one space before each star |
| Lines with no star, and one of them is the item `* x` of a Markdown list | Removes the indentation of the other lines, or keeps the `*` of the item |
| A star with no space after it, and a star with three spaces | Removes no space, or all of them |
| A content line that starts with a tab after the star, in a fence indented by two spaces | Loses the two spaces that come from the tab |
| A blank line in a fence, with a star, and with nothing | Drops the line, or gives it the wrong offset |
| A comment on one line, with a title and no fence | Fails on a comment with no second line |
| A closing line with `*/` right after its backticks | Reads `*/` as part of the closing line |
| A title with spaces and a tab around it, and a tag with no title | Keeps the spaces, or gives an empty title |
| `@Example` | Compares the case |
| Text and then `@example` in the middle of a line | Looks for tags only at the start of a line |
| `@examples`, `me@example`, `(@example`, and `\@example`, each with a fence on the next line | Finds the letters anywhere, and selects the fence |
| Each block tag of the list, after an example and before a fence | Leaves out one tag of the list |
| A block tag before a tab, and one at the end of a line, with LF, CRLF, and a lone CR | Looks only for a space after the tag |
| `@example T @param x` on one line, and then a fence | Takes the rest of the line as the title, or selects the fence |
| `@examples` after an example with a title, and then a fence | Ends the example, or changes its title |
| `` `a @example b` ``, and then a fence | Finds a tag in inline code |
| `` `a` @example `b` ``, and one backtick before `@example T` with no backtick after it, each with a fence | Finds no tag after a backtick |
| `<!--`, `@example T`, a `ts` fence, `-->`, and a second `ts` fence, each on its own lines | Finds no tag in the comment, or ends the example at `-->` |
| The same without `-->` | Finds no tag after `<!--` |
| A fence with the lines `@Component` and `@example no`, and then a second fence | Ends the example inside the first fence |
| A fence with `@example no` on its opening line, and an empty closed fence right before `@example T` | Looks only at the content lines of a fence |
| A quoted fence that nobody closed, and then `@example T` with a fence outside the quote | Finds the tag after the quote ends |
| The same comment with fences of tildes | Finds the tags before the fences |
| Two examples, each with two fences | Gives every fence the first title, or the last |
| An example, then `@param` with a fence | Leaves the example open to the end of the comment |
| An example, then `@public`, `@since`, and `{@link X}`, and then a fence | Ends the example at any tag |
| `<p>` on the line before `@example` | Reads the whole comment as one page |
| `@example <p>` right before a fence, and `@example` right before a fence indented by four spaces | Starts the part after the tag, or on the next line |
| A list item on the line before `@example`, and then a fence indented by two spaces with a content line that is not indented | Reads the whole comment as one page |
| Under `@remarks`, a `js` fence that the author forgot to close, and then `@example` with a `ts` fence | Reports a closed `js` fence and nothing else |
| The same without the last closing line | Reports `HidesExample`, or passes over the fence |
| `@example` with `` ```ts `` after it on the same line, a content line, and `` ``` ``, and the same with `~~~typescript` and `~~~` | Takes the opening line as the title, or reports only one of the two refusals |
| `@example` with `` > ```ts `` after it on the same line, and the same with the markers of a list | Takes the line as the title |
| ```` ```` @example `x` ````, and then a `ts` fence: at the start of a line, after `> `, after four spaces, inside a fence, and after `<p>` | Finds the tag |
| ```` ```` @example x ```` in a fence of three backticks | Finds no tag, although the text before it closes the fence |
| `@example My title`, and then `` ```ts `` on the same line, a blank line, and a `ts` fence | Refuses the line of the tag, or gives the fence no title |
| `@example` with `` ```tsx `` after it on the same line, a blank line, and a `ts` fence | Refuses the opening line of any language, or gives the fence no title |
| A comment that ends inside a fence | Says that the author closed the fence |
| Text that starts with `/*` or `//`, text with no `*/`, text with `*/` before its end, `/**/`, and `/**/ x */` | Returns an empty list, or reads a part of the text |
| `/***/` and `/** */` | Returns `Option.none()` |

These rows test `decideCommentFence`:

| What Snoot read | Wrong program |
| --- | --- |
| A closed `ts` fence in an example, with each mode, and with none | Gives a title only to a fence with no mode |
| A closed `ts` fence outside an example | Selects it |
| The same fence with two unknown words | Refuses it |
| A `ts` fence with an unknown word and a `js` fence, neither closed, in an example and outside one | Passes over one of the four, or reports the word outside an example |
| A closed `ts` fence with an unknown word and two hidden opening lines, in an example and outside one | Passes over it outside an example, reports the word there, or reports only the first line |
| A failed opening in an example, and outside one | Passes over one of the two |
| A title, and a different name on the opening line | Takes the title of the example |
| A title, and a blank name | Gives a blank title, or none |
| A title, a blank name, and then a good name | Looks only at the first name |
| A failed opening and an unclosed `js` fence in an example with a title | Gives no title |
| A refused fence in an example with a title and no name | Drops the title |

Add three properties:

- For any text, and for any whole comment that the generator builds around any text without `*/`, `readComment` returns a value. For any value that the schema of its result accepts, `decideCommentFence` returns a decision. Show that each test can fail with a version that throws.
- Build a comment from parts whose answers are known: a summary, and examples and other blocks with fences that Snoot selects, passes over, and refuses. Vary the indentation, the stars, and the line endings, and put an emoji in the text before the comment. Every comment has at least two block tags. While building, record every offset, title, content line, and decision. Do not compute the record with `readComment`, `readFences`, or micromark.
- Take a Markdown page with no block tag, no `*/`, and no byte order mark at its start. Put ` * ` before each line and read the comment. The fences and the failed openings are the same as those of `readFences` on the page in every field, except for the offsets. The second property checks the offsets.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) apply here too. Change the tests of M1a only where the title moves, and keep each of their cases.

- A test must not depend on luck. If a test needs a kind of input, build that kind into every input that it generates.
- No pattern may repeat a group over a text of any length, because the search then fails on a very long line. Test `readComment` with a line of 12 million list markers before a fence, and with a title of 12 million characters.
- The title moves in `src/domain/decision.ts`. Change the three selected fences in `test/domain/decisions.ts`, and the expected values and the two examples in `test/program/page-plan.ts`. Correct the comment of `PassedOver`, because a TypeScript fence outside an example is passed over too.

## Before the session opens

The coordinator does the steps that M1a lists, and also these:

1. Name the later task that uses each part of the result. If no task uses a part, remove it from this document.
2. Write the scripts that compare the finished code with random comments, and list what each script leaves out. One script is a separate version of these rules. The coordinator has written it, and it agrees with TSDoc 0.17.1 on the titles of 79,831 of 80,000 random comments. In each difference that the coordinator read, an HTML tag was right before a fence.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tables and properties here.
- The coordinator has compared the code with TSDoc 0.17.1 on at least 40,000 random comments, outside the repository, because TSDoc is not a dependency. Each example of a comment has a title of its own and a fence, so that the titles show which examples each program found. The two lists of titles are the same, or a difference comes from ruling 5, 7, or 10. The coordinator records the seed, and counts the comments and the examples for each kind of difference.
- The coordinator has counted the characters that `readFences` reads for a comment with 10,000 tags, and for one with 10,000 tags inside one fence. Both counts are at most twenty times the length of the comment.
