# M1b4: find the tags of a comment with TSDoc's parser

This is a draft. The owner, Ethan Kent, has not approved it for implementation.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Problem

[VISION.md](../../VISION.md) says that Snoot finds `@example` blocks by the rules of TSDoc. Since [M1b](m1b-read-comments.md), Snoot has used its own rules for tags, and they differ from TSDoc. In this comment, TSDoc finds an example, and Snoot passes over it without an error:

````text
/**
 * Use \` here @example `x`
 * ```ts
 * a
 * ```
 */
````

Our only recorded reasons against TSDoc's parser, `@microsoft/tsdoc`, were that it gives no positions and cannot read a fence of four backticks. The first is false for tags. The second is true, and is a reason to read the fences with another parser.

## Input domain

The input is one documentation comment, as in M1b. Snoot does not read `tsdoc.json`, so a tag that a project defines does not end an example.

## What to build

Snoot sees a tag exactly where TSDoc sees one. `@microsoft/tsdoc` 0.17.1 finds the block tags, and micromark still reads the fences. `commentText` still removes the stars.

1. Give the comment to TSDoc. Visit every node of the tree that it returns, without recursion. Keep each `DocBlockTag` whose name TSDoc defines as a block tag, with its name and the offset of its first token. Leave out tags such as `@public`, tags that TSDoc does not know, and words such as `@Injectable`.
2. TSDoc keeps only the last `@remarks`, `@privateRemarks`, `@deprecated`, and `@returns` of a comment. So give its parser a configuration without these four names, and the tags then stay in the tree. They still count as block tags in step 1.
3. Read the text of the comment with `readFences`, to learn which tags are on a content line of a closed fence. Then put a blank line before the `@` of each other tag that has only spaces or tabs before it on its line, and read the text again. A block before the tag, such as `<p>`, then ends there. The results come from this second reading, without the added lines. The content lines of a fence never change.
4. A fence or a failed opening belongs to the last block tag before it. If that tag is `@example`, it is in an example.
5. From the same tree, take each `DocFencedCode` whose first word is exactly `ts` or `typescript`, if the last block tag before it is `@example`. Its offset is that of the first token of its first child. If Snoot neither selects nor refuses a fence at that offset, the result has `FenceNotRead` there.
6. If a line starts with `@example` after only spaces or tabs, in upper or lower case, and a space, a tab, or the end of the line follows, TSDoc should see a tag there. If it does not, and the line is not in a closed fence, the result has `TagNotSeen` at the `@`.

The title of an example and the opening line on the line of the tag keep the rules of M1b, with its rulings 5, 6, and 13.

Remove the code for tags that this replaces: `comment-tags.ts`, `comment-ticks.ts`, `comment-probe.ts`, `comment-horizon.ts`, and `comment-parts.ts` in `src/format`. Keep `comment-text.ts`. TSDoc removes the spaces at the ends of lines, and these can be part of the code of an example.

Step 5 makes this true: Snoot checks each TypeScript fence that TSDoc finds in an example, or reports an error at its offset.

## Libraries considered

- Depend on `@microsoft/tsdoc`: it finds the tags and gives their positions. [The review](../dependency-intake.md) has the details, and says why we do not vendor it. Owner, 2027-01-01: "Yes to all."
- Depend on `micromark`: it reads the fences, as in M1a. TSDoc's parser does not read a fence of four backticks or of tildes. Owner, 2026-12-29: "Use micromark."

## The new errors

Add two members to `CommentReading`, each with an offset, and two to the end of `ProblemKind`. `decideCommentFence` refuses each one with the problem of the same name.

| Name | Title | What the message has to say, when a later task writes it |
| --- | --- | --- |
| `FenceNotRead` | That of the example | TSDoc finds an example here, but Markdown does not show this fence. It is in HTML or in another fence. |
| `TagNotSeen` | None | TSDoc does not see this `@example`. Look at the fence before it: it may be indented, empty, or not closed. |

## Results

In this table and in the tests, `FENCE` is a closed `ts` fence with the line `a`. Each row passed in the coordinator's script, and its wrong programs failed there. Each wrong program changes the logic of the script, and none changes the expected result. The code will use TSDoc's parser, so that parser cannot check it, and the table gives each result in full.

| Comment | Result | Wrong program |
| --- | --- | --- |
| `` Use \` here @example `x` ``, `FENCE` | Checked | The rules for tags before this task |
| ```` ``` @example `x` ``` ````, `FENCE` | Checked | The same. Also one that cuts the comment at each tag, and one that puts a blank line before every tag |
| `` `a @example b` ``, `FENCE` | Outside an example | Finds tags with a pattern |
| `` \` ` @example ` ``, `FENCE` | Outside an example | The rules for tags before this task |
| `@example T`, `` Use ```` here @param x `y` ``, `FENCE` | Checked | The rules for tags before this task |
| `~~~md`, `@example T` after two spaces, `~~~`, `FENCE` | The first fence outside an example, with one content line that keeps its spaces. `FENCE` checked | The rules before this task, cuts the comment at each tag, or adds a blank line in a fence |
| `` ```js ``, `@example T`, `` ``` ``, `FENCE` | Both outside an example, and no error | Finds tags with a pattern, or reports `TagNotSeen` in a fence |
| `@example T`, and a `ts` fence in a list item with the content line `@returns y` | Checked | Adds a blank line in a fence |
| `<p>`, `@example T`, `FENCE` | Checked | Leaves out the blank line before the tag |
| `@example T`, `FENCE`, `@param x`, `FENCE` | The first checked, and the second outside an example | Every fence after an `@example` is in an example, or every fence after any tag |
| `FENCE`, `@example T`, `FENCE` | The first outside an example, and the second checked | If a comment has an `@example`, all its fences are in an example |
| `@remarks`, `FENCE` | Outside an example, and no error | Every fence after any tag is in an example, or step 5 looks at every fence |
| `@Example T`, `FENCE` | Checked | Compares the name with its case |
| `@example T`, `@since 1.0`, `FENCE` | Checked | Every tag ends an example |
| `@example T @public`, `FENCE` | Checked, with the title `T @public` | Every tag ends an example |
| `@example T`, `Use the @Injectable decorator.`, `FENCE` | Checked | Every tag ends an example |
| `@example T`, `@remarks`, `FENCE`, `@remarks`, `x` | Outside an example | TSDoc's own configuration |
| `@example T @param x`, `FENCE` | Outside an example | Every fence after an `@example` is in an example |
| `` @example ```ts ``, `a`, `` ``` `` | `NotOpened` on the line of the tag, and `NeverClosed` at the last line | Leaves out the opening line on the line of the tag |
| `@example T`, and a `ts` fence with the lines `a` and two spaces, three spaces, and `b` | Checked, with every space | Takes the lines from TSDoc |
| `@example T`, `<!--`, `FENCE`, `-->`, and the same with `<pre>` and `</pre>` | `FenceNotRead` at `FENCE` | Leaves out step 5 |
| `@example T` and `FENCE`, both in a `md` fence of four backticks | The outer fence outside an example, and `FenceNotRead` at `FENCE` | Leaves out step 5, uses it only for HTML, or cuts the comment at each tag |
| `@example T`, and then `FENCE` in a `md` fence of four backticks | The outer fence passed over, and `FenceNotRead` at `FENCE` | Leaves out step 5, or uses it only for HTML |
| `@example T`, `` ```ts ``, `a`, `` ``` x `` | One error, `NeverClosed` | Reports the fence again by step 5 |
| `@example T`, `~~~md`, `words`, `FENCE` | `NeverClosed` at the first fence, and `FenceNotRead` at `FENCE` | Leaves out step 5 |
| `@example T`, `` ```ts{1,3} ``, `a`, `` ``` `` | Passed over, as before | Takes the letters `ts` as the whole first word |
| `@example A`, `` ```js `` after one space, `x`, `` ``` ``, `@example B`, `FENCE` | `TagNotSeen` at the second tag, and `FENCE` checked in `A` | Leaves out step 6 |
| `` ```js ``, `` ``` ``, a blank line, `@example T`, `FENCE` | `TagNotSeen` at the tag, and `FENCE` outside an example | Leaves out step 6 |
| `@param x`, `@example T`, `FENCE`, with LF, and with CRLF | Checked, at the offset in the file | Counts the added blank lines in the offsets |

## What Snoot still passes over

If TSDoc does not see an `@example`, and the line does not start with it, Snoot passes over the example without an error. Two examples are a tag in the middle of a line after an unclosed fence, and a tag after the marker of a list. Step 6 does not look there, because such text is often inline code.

## Evidence

The coordinator tried this design in a script, outside the repository. In 88,714 random comments with the seed 7, and 58,308 with the seed 88, TSDoc found 33,609 and 22,436 TypeScript fences in examples. Snoot would check each one, or report an error at its offset. Without step 5, the same search lost 5,225 fences in 31,563 comments. The random comments vary the tags, the inline tags, HTML, outer fences, quotes, lists, indentation, stars, CRLF, and unclosed and empty fences. They have no lone CR, and do not vary `tsdoc.json`. The script uses `readFences`, so it cannot find a mistake there.

The coordinator also read 14,045 source files on one computer, most of them from installed packages. They have 6,986 different comments with `@example`. In 6,973 of them, the script selects and refuses the same fences as Snoot does today. TSDoc does not see 7 of the 7,967 `@example` tags that start a line. Step 6 reports 3 of the 7, each after an indented fence in the types of Bun.

The other 13 comments differ in two ways. In 11, the script reports a new error: `TagNotSeen` in 3, and `FenceNotRead` in 8 that Snoot already refuses for another fence. In the other 2, the script accepts a word on an opening line that Snoot refuses, because the script does not read those words.

TSDoc's parser has many `throw` statements. None ran in 44,468 real comments or in the random ones. Its time grows with the square of the number of lines for some malformed tags. For 4,000 lines of ` * @param x {`, it took 204 ms, and micromark took 28 ms. The coordinator accepts this, because such a comment is not one that people write.

## Rulings

1. Owner, 2027-01-01: Snoot sees the tags that TSDoc sees. This replaces the rules for tags of M1b, and its rulings 10 and 12.
2. Owner, 2027-01-01: a TypeScript fence that HTML hides under an `@example` is an error.
3. Owner, 2027-01-01: a sample of an example in a longer fence is an error, if TSDoc finds an example there.
4. Owner, 2027-01-01: a lone CR still ends a line.
5. Owner, 2027-01-01: if a line starts with `@example` and TSDoc does not see the tag, that is an error.
6. Coordinator, 2027-01-01: step 5 has no exceptions, so a comment with an unclosed fence can have two errors for one mistake. An exception would have to say where an unclosed fence in a quote or list ends.
7. Coordinator, 2027-01-01: if TSDoc's parser throws, Snoot lets the error stop the run. Catching it would hide an example.

## Tests

The rules for tests in [M1b](m1b-read-comments.md#tests) apply. Test every row of the results, and compare the whole result, with every offset, title, and content line. Test that `decideCommentFence` refuses each new member with its own problem and title.

An agent that read an earlier draft as its builder built most of it in a copy, and 15 of 237 tests of comments failed. They are in `read-comment-blocks`, `read-comment-html`, `read-comment-pairs`, `read-comment-tags`, `read-comment-tick-tag`, and `read-comment-work` in `test/format`, and in `test/program/generated-comments.test.ts`. The implementer may change the expected result of a test only if this document gives the new result, and lists each one in the handoff with the step that changes it. If a test fails and no step explains it, stop and report it.

Keep the limit on what `readFences` reads at ten times the length of the comment. Step 3 reads the text twice.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) and [M1b](m1b-read-comments.md#rules) apply. The implementer edits no document. The linter refuses `instanceof`, and the builder's `Schema.is(Schema.instanceOf(...))` passed it.

Before the implementation starts, the coordinator adds the package, its lockfile entry, and its name in `tools/gates/core-imports.rule.js`.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tests here.
- The five files named above are gone, and nothing imports them.
- The coordinator has repeated both searches of "Evidence" on the finished code, with at least 100,000 random comments. Before that, the coordinator has seen the random search fail on a copy of the code without step 5.
- The coordinator has looked for random groups of lines whose reading time grows with the square of their number, and has compared each one with the time of TSDoc and of micromark alone.
- The coordinator has corrected M1b, M1b2, REVIEW.md, and ARCHITECTURE.md where this task makes them untrue, and the owner has accepted the edits.
