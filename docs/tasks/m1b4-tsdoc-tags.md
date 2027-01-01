# M1b4: read a comment as TSDoc does

Ethan Kent, the owner of Snoot, approved this task for implementation on 2027-01-01.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Problem

[VISION.md](../../VISION.md) says that Snoot finds `@example` blocks by the rules of TSDoc. Since [M1b](m1b-read-comments.md), Snoot has used its own rules for tags, and the rules of CommonMark for fences. Both differ from TSDoc. In this comment, from the package `expect-type`, TSDoc finds an example, and Snoot refuses it:

````text
/**
 * @example
 * <caption>Using inferred type syntax by passing a value</caption>
 * ```ts
 * expectTypeOf({ a: 1 }).toEqualTypeOf({ a: 1 })
 * ```
 */
````

On 2027-01-01, the owner gave two questions for every case like this, in this order: what does TSDoc do, and what is the most correct thing?

## Input domain

The input is one documentation comment, as in M1b. Snoot does not read `tsdoc.json`, so a tag that a project defines does not end an example.

## What to build

`@microsoft/tsdoc` 0.17.1 finds the block tags and the fences. micromark reads only the fences that TSDoc does not find, such as those of tildes, of four backticks, or after spaces. `commentText` still removes the stars.

1. Replace each lone CR in the comment with LF, which changes no offset, and give the result to TSDoc. Visit every node of the tree that it returns, without recursion. Keep each `DocBlockTag` whose name TSDoc defines as a block tag, with its name and the offset of its first token. Leave out tags such as `@public`, tags that TSDoc does not know, and words such as `@Injectable`.
2. TSDoc keeps only the last `@remarks`, `@privateRemarks`, `@deprecated`, and `@returns` of a comment. So give its parser a configuration without these four names, and the tags then stay in the tree. They still count as block tags in step 1.
3. From the same tree, take each `DocFencedCode`, with the offsets of its opening marks, its closing marks, and the end of the closing marks. Snoot reads each one as a closed fence. Its content lines are the lines of the comment between the marks, with the spaces at their ends, which TSDoc removes. To get the words and the lines, give this text to `readFences` alone, between marks that are longer than every run of backticks in the content.
4. Read the whole text once with `readFences`. Call a closed fence of this reading an outer fence if TSDoc does not find it and it does not start in a fence of TSDoc.
5. Cut the text at the `@` of each block tag that has only spaces or tabs before it on its line, and take out each fence of TSDoc. Do not cut or take out anything on a content line of an outer fence. Read each piece that is left with `readFences`, as a page of its own. Leave out a reading that starts in a fence of TSDoc. After such a fence, the next piece starts on the next line, so text after its closing marks opens no fence.
6. A fence or a failed opening belongs to the last block tag before it. If that tag is `@example`, it is in an example.
7. In the whole reading of step 4, a closed fence can hide an opening line. If it starts at the offset of a fence of TSDoc, the fence of TSDoc hides the same lines. For this fence and for every fence of step 5, a hidden opening line counts only if no reading of steps 3 and 5 is a fence at its offset. This keeps the error of [M1a2](m1a2-lost-examples.md) for an author who forgets to close a fence.
8. If a line starts with `@example` after only whitespace, in upper or lower case, and whitespace or the end of the line follows, TSDoc should see a tag there. Whitespace is every character that `\s` matches in JavaScript. If TSDoc does not see it, and the line is not on a content line of a closed fence in the reading of step 4, the result has `TagNotSeen` at the `@`.

Return all the readings in the order of their offsets. The title of an example and the opening line on the line of the tag keep the rules of M1b, with its rulings 5, 6, and 13.

Remove the code that this replaces: `comment-tags.ts`, `comment-ticks.ts`, `comment-probe.ts`, `comment-horizon.ts`, and `comment-parts.ts` in `src/format`.

Snoot then reads each TypeScript fence that TSDoc finds in an example, with the code that TSDoc gives. It refuses such a fence only for its opening line, or because it hides an opening line.

## Libraries considered

- Depend on `@microsoft/tsdoc`: it finds the tags and the fences, and gives their positions. [The review](../dependency-intake.md) has the details, and says why we do not vendor it. Owner, 2027-01-01: "Yes to all."
- Depend on `micromark`: it reads the fences that TSDoc's parser does not find. Owner, 2026-12-29: "Use micromark."

## The new error

Add `TagNotSeen` to `CommentReading`, with an offset, and to the end of `ProblemKind`. `decideCommentFence` refuses it with the problem of the same name, and with no title. When a later task writes the message, it has to say that TSDoc does not see this `@example`, and give the likely causes: a fence before it that is indented, empty, or not closed, an inline tag such as `{@link` that does not end on its line, or a nonbreaking space right before or after the tag.

## Results

Each entry has the lines of a comment, its result, and the wrong programs that give another result. Put ` * ` before each line, and `/**` and ` */` on lines of their own. The offsets count from the start of the comment. `Checked` is a selected fence, and `Passed` is a fence that Snoot passes over. The text in braces is the content, with `|` between lines. The list leaves out the words of the opening line, their offsets, those of the content lines, the spaces that a tab leaves, and the hidden opening lines. The tests must state them, as the tests of M1b do. `in` gives the title of the example. A script wrote this list, and each wrong program changed the logic of that script.

`````text
["Use \\` here @example `x`","```ts","a","```"]
  Checked@35 in "`x`" {a}
  fails: oldReader
["``` @example `x` ```","```ts","a","```"]
  Checked@31 in "`x` ```" {a}
  fails: oldReader, cutAll
["`a @example b`","```ts","a","```"]
  Passed@25 outside {a}
  fails: everyAt
["\\` ` @example `","```ts","a","```"]
  Passed@26 outside {a}
  fails: oldReader
["@example T","Use ```` here @param x `y`","```ts","a","```"]
  Checked@51 in "T" {a}
  fails: oldReader
["~~~md","  @example T","~~~","```ts","a","```"]
  Passed@7 outside {  @example T}; Checked@39 in "T" {a}
  fails: oldReader
["```js","@example T","```","```ts","a","```"]
  Passed@7 outside {@example T}; Passed@37 outside {a}
  fails: unseenInFence
["@example T","- ```ts","  @returns y","  ```"]
  Checked@23 in "T" {@returns y}
  fails: onlyTsdoc
["<p>","@example T","~~~ts","a","~~~"]
  Checked@28 in "T" {a}
  fails: noCut
["@example T","```ts","a","```","@param x","```ts","a","```"]
  Checked@21 in "T" {a}; Passed@54 outside {a}
  fails: everAfter, anyTag
["```ts","a","```","@example T","```ts","a","```"]
  Passed@7 outside {a}; Checked@42 in "T" {a}
  fails: anyFence
["@remarks","```ts","a","```"]
  Passed@19 outside {a}
  fails: anyTag
["@Example T","```ts","a","```"]
  Checked@21 in "T" {a}
  fails: exactName
["@example T","@since 1.0","```ts","a","```"]
  Checked@35 in "T" {a}
  fails: allTags
["@example T @public","```ts","a","```"]
  Checked@29 in "T @public" {a}
  fails: allTags
["@example T","Use the @Injectable decorator.","```ts","a","```"]
  Checked@55 in "T" {a}
  fails: allTags
["@example T","@remarks","```ts","a","```","@remarks","x"]
  Passed@33 outside {a}
  fails: default
["@example T @param x","```ts","a","```"]
  Passed@30 outside {a}
  fails: everAfter
["@example ```ts","a","```"]
  NotOpened@16 on the tag's line; NeverClosed@30 in ""
  fails: noOnTag
["@example T","```ts","a  ","   ","b","```"]
  Checked@21 in "T" {a  |   |b}
  fails: trimLines
["@example T","<!--","```ts","a","```","-->"]
  Checked@29 in "T" {a}
  fails: noTsdocFence
["@example T","<pre>","```ts","a","```","</pre>"]
  Checked@30 in "T" {a}
  fails: noTsdocFence
["````md","@example T","```ts","a","```","````"]
  Passed@7 outside {@example T|```ts|a|```}; Checked@31 in "T" {a}
  fails: noTsdocFence
["@example T","````md","```ts","a","```","````"]
  Passed@21 in "T" {```ts|a|```}; Checked@31 in "T" {a}
  fails: noTsdocFence
["@example T","```ts","a","``` x"]
  Checked@21 in "T" {a}
  fails: noTsdocFence
["@example T","~~~md","words","```ts","a","```"]
  NeverClosed@21 in "T"; Checked@39 in "T" {a}
  fails: noTsdocFence
["@example T","```ts{1,3}","a","```"]
  Passed@21 in "T" {a}
  fails: prefixWord
["@example A"," ```js","x","```","@example B","```ts","a","```"]
  NeverClosed@22 in "A"; Passed@36 in "A" {@example B}; TagNotSeen@43; NeverClosed@71 in "A"
  fails: noUnseen
["```js","```","","@example T","```ts","a","```"]
  Passed@7 outside {```||@example T}; TagNotSeen@27; NeverClosed@55 outside
  fails: noUnseen
["@param x","@example T","```ts","a","```"] with CRLF
  Checked@36 in "T" {a}
  fails: partOffset
["@param x","@example T","```ts","a","```"]
  Checked@33 in "T" {a}
  fails: partOffset
["- prose","  @example T","  ```ts","a","  ```"]
  Checked@36 in "T" {a}
  fails: noCut
["<p>","@example A","~~~ts","x","@example B","y","~~~"]
  NeverClosed@28 in "A"; NeverClosed@61 in "B"
  fails: noCut
["<!--","~~~ts","a","~~~","@param x","-->"]
  NotOpened@15 outside
  fails: noCut
["<pre>","@example T","~~~ts","a","~~~","</pre>"]
  Checked@30 in "T" {a}
  fails: noCut
["@remarks","``` @param x @see y","``` @param x @see y"]
  NeverClosed@19 outside
  fails: cutAll
["@example T","@privateRemarks","```ts","a","```","@privateRemarks","x"]
  Passed@40 outside {a}
  fails: default
["@example T","@deprecated","```ts","a","```","@deprecated","x"]
  Passed@36 outside {a}
  fails: default
["@example T","@returns","```ts","a","```","@returns","x"]
  Passed@33 outside {a}
  fails: default
["@returns x","@example T","```ts","a","```","@returns y","```ts","a","```"]
  Checked@35 in "T" {a}; Passed@70 outside {a}
  fails: everAfter
["@default"," ```js","x","```","@Example\tB","```ts","a","```"]
  NeverClosed@20 outside; Passed@34 outside {@Example	B}; TagNotSeen@41; NeverClosed@69 outside
  fails: noUnseen
["@default"," ```js","x","```","@example","```ts","a","```"]
  NeverClosed@20 outside; Passed@34 outside {@example}; TagNotSeen@41; NeverClosed@67 outside
  fails: noUnseen
["@default"," ```js","x","```","@examples","```ts","a","```"]
  NeverClosed@20 outside; Passed@34 outside {@examples}; NeverClosed@68 outside
  fails: nearName
["@example T","<pre>","```typescript no_run","a","```","</pre>"]
  Checked@30 in "T" {a}
  fails: noTsdocFence
["@example T","<pre>","```TS","a","```","</pre>"]
  Passed@30 in "T" {a}
  fails: anyCase
["@example T","~~~ts","b","~~~","```ts","a","```"]
  Checked@21 in "T" {b}; Checked@42 in "T" {a}
  fails: unsorted
["@example T","~~~md","words","````","~~~ x","```ts","a","```","~~~"]
  Passed@21 in "T" {words|````|~~~ x|```ts|a|```}; Checked@56 in "T" {a}
  fails: noTsdocFence
["```ts","a","``` @example T","```ts","a","```"]
  Passed@7 outside {a}; Checked@39 in "T" {a}
  fails: noTsdocFence
["@example T","```js","```","```ts","a","```"]
  Passed@21 in "T" {```}; NeverClosed@51 in "T"
  fails: sameMarks
["@example T","~~~ts","a","```","b","```","~~~"]
  Checked@21 in "T" {a|```|b|```}; Passed@35 in "T" {b}
  fails: onlyTsdoc
["@example T","```ts","a","```","~~~ts","b","~~~"]
  Checked@21 in "T" {a}; Checked@42 in "T" {b}
  fails: onlyTsdoc
["@example","<caption>T</caption>","```ts","a","","b","```"]
  Checked@43 in "" {a||b}
  fails: noTsdocFence
["@example A","```js","x","@example B","```ts","y","@example C","```js","z","```"]
  HidesExample@21 in "A" {x|@example B}; Passed@77 in "C" {z}
  fails: noHides
["```js","a","@example T","```ts","a","```"]
  HidesExample@7 outside {a|@example T}; NeverClosed@49 outside
  fails: noHides
["> @example x","~~~md","```ts","a","~~~","words","```ts","a","```"]
  Passed@23 in "x" {```ts|a}; Checked@32 in "x" {a|~~~|words}
  fails: double
["@example T","```ts","a","``` x","  ```ts","b","  ```"]
  Checked@21 in "T" {a}; Checked@46 in "T" {b}
  fails: hidesRead
["@example T","  ```js","```ts","a","  ``` x","```"]
  Passed@23 in "T" {```ts|a|``` x}; Checked@32 in "T" {a}
  fails: hidesRead
["@example T","```ts","a","``` ~~~ts","b","~~~"]
  Checked@21 in "T" {a}; NeverClosed@53 in "T"
  fails: restOfLine
["@example T","<pre>","```ts","a","```","~~~ts","b","~~~","</pre>"]
  Checked@30 in "T" {a}; Checked@51 in "T" {b}
  fails: onlyTsdoc
["@example T","@jsx h","```ts","a","```"]
  Passed@31 outside {a}
  fails: oldReader
["@example T","```ts","a","```","@returns","```ts","a","```"] with a lone CR
  Checked@21 in "T" {a}; Passed@54 outside {a}
  fails: rawCR
`````

These are the wrong programs:

| Name | What it does |
| --- | --- |
| `oldReader` | The code before this task |
| `noTsdocFence` | Reads every fence with micromark |
| `onlyTsdoc` | Leaves out micromark |
| `noCut` | Does not cut the text |
| `cutAll` | Also cuts at a tag in the middle of a line |
| `everyAt` | Finds tags with a pattern |
| `allTags` | Counts every tag of TSDoc as a block tag |
| `default` | Uses TSDoc's own configuration |
| `exactName` | Compares the name of the tag with its case |
| `everAfter`, `anyTag`, `anyFence` | Every fence after an `@example` is in an example, every fence after any tag, or all the fences if the comment has an `@example` |
| `prefixWord`, `anyCase` | Accepts a longer first word, or upper case |
| `trimLines` | Takes the lines from TSDoc |
| `sameMarks` | Reads a fence of TSDoc between three backticks |
| `rawCR` | Gives TSDoc the comment with each lone CR |
| `restOfLine` | Starts the next piece right after the closing marks |
| `hidesRead` | Counts a hidden opening line that another reading finds |
| `partOffset` | Gives an offset in the piece |
| `noHides` | Leaves out step 7 |
| `double` | Keeps a reading that starts in a fence of TSDoc |
| `unsorted` | Does not sort the readings |
| `noOnTag` | Leaves out the opening line on the line of the tag |
| `noUnseen`, `unseenInFence`, `nearName` | Leaves out step 8, uses it in a fence too, or accepts a longer name |

Test `TagNotSeen` again in a comment that does not start at offset 0, that has an emoji before the error, and that mixes LF, CRLF, and a lone CR in the lines before it.

## What Snoot still passes over

TSDoc finds no example in these comments, so Snoot reports nothing:

- A tag in the middle of a line that TSDoc does not see, as in `` `a @example b` ``, or after four or seven backticks. Such text is often inline code. The owner accepted this on 2027-01-01. It replaces the decision of 2026-12-31 to report such a line.
- A tag after the marker of a list or quote that TSDoc does not see.
- A tag on a content line of a fence that is closed in Markdown. An author can show a tag there on purpose. If the author forgot to close a fence, Markdown closes it at the next one, and a tag between them is such a line.

TSDoc finds the example in this one, but not the fence, and Markdown does not show it. The owner accepted it on 2027-01-01:

- A fence of tildes or of four backticks in an HTML block that starts after the tag, with no fence of TSDoc between them.

## Evidence

The coordinator tried this design in a script, outside the repository. It read 14,045 source files on one computer, most of them from installed packages. They have 6,986 different comments with `@example`, in which TSDoc finds 3,103 TypeScript fences in examples. The script reads each one with the code that TSDoc gives, apart from spaces at the ends of lines.

In 6,963 of the comments, the script selects and refuses the same fences as Snoot does today. In 18, it checks the fences after a `<caption>`, which Snoot refuses. In 3, all from the types of Bun, an indented fence hides the next tag from TSDoc, and the script reports errors where Snoot reports none. In the other 2, the script accepts a word on an opening line that Snoot refuses, because the script does not read those words.

In 148,660 random comments, with the seeds 7 and 88, TSDoc found 56,751 TypeScript fences in examples. The script read each one with the code that TSDoc gives, as above. On an earlier version of the script, the same search found 582 mistakes in 7,237 fences with the wrong program `sameMarks`, and 4,287 in 7,371 with `noTsdocFence`. The random comments vary the tags, the inline tags, HTML, outer fences, quotes, lists, indentation, stars, the three line endings, and unclosed and empty fences. The expected code comes from TSDoc's own property `code`, which the script does not use to read a fence.

TSDoc's parser has many `throw` statements. None ran in 44,468 real comments or in the random ones. Its time grows with the square of the number of lines for some malformed tags. For 4,000 lines of ` * @param x {`, it took 204 ms, and micromark took 28 ms.

## Rulings

1. Owner, 2027-01-01: for every question about reading a comment, ask first what TSDoc does, and then what is the most correct thing.
2. Owner, 2027-01-01: if TSDoc finds a fence, Snoot reads it as TSDoc does, also in HTML and in a longer fence. This replaces ruling 7 of M1b for these fences.
3. Owner, 2027-01-01: Snoot sees the tags that TSDoc sees. This replaces the rules for tags of M1b, and its rulings 10 and 12.
4. Owner, 2027-01-01: if a line starts with `@example` and TSDoc does not see the tag, that is an error.
5. Owner, 2027-01-01: a lone CR still ends a line.
6. Owner, 2027-01-01: if TSDoc's parser throws, the error stops the run, because catching it could hide an example. This replaces the rule of M1b that `readComment` always returns a value. Test with a parser that throws that the error is not lost.
7. Owner, 2027-01-01: TSDoc may take time that grows with the square of the length on malformed tags. The timing tests of M1b keep their comments and limits.
8. Coordinator, 2027-01-01: keep the error for a hidden opening line, as step 7 says. If an author forgets to close two fences, TSDoc pairs the wrong marks, and an example between them is lost without this error.
9. Coordinator, 2027-01-01: two rows of the table in [M1b2](m1b2-html-comments.md) change. A `ts` fence in an HTML comment is a closed fence outside an example, with no tag, and with `@param x` after it.
10. Owner, 2027-01-01: a tag on a content line of a fence that is closed in Markdown gives no `TagNotSeen`, as step 8 says.

We added these rulings after the first review of the code:

11. Owner, 2027-01-01: if whitespace other than a space or a tab, right before or after `@example`, hides the tag from TSDoc, that is the error of step 8. The step covered only spaces and tabs before.
12. Coordinator, 2027-01-01, by ruling 1: on a later line, `commentText` leaves out every whitespace character before the star, as TSDoc does. M1b said spaces and tabs.
13. Owner, 2027-01-01: on the opening line of a fence, every whitespace character counts as a space does, in comments and on Markdown pages. It can come before the language, end it, and split words outside quotes. This changes the rule of [M1a](m1a-find-fences.md#the-opening-line), which said spaces and tabs. Without it, Snoot passed over an example with a nonbreaking space after `ts`, and reported nothing.

## Tests

The rules for tests in [M1b](m1b-read-comments.md#tests) apply. Test every entry of the results, and compare the whole result, with every offset, title, and content line.

The coordinator built this design in a copy, and ran the tests in `test`. Of 414, 15 needed a new result, and two needed the other changes below. Change no other expected result. If another test fails, stop and report it. For these 10, `Closed` is a closed fence, whatever Snoot decides about it:

`````text
finds no tag on an opening line, and one after an empty fence
  Closed@7 outside {a}; Closed@40 outside {```|@example T}; TagNotSeen@54; NeverClosed@82 outside
keeps a tag after backticks that close a fence
  HidesExample@19 outside {```` @example x}; NeverClosed@61 outside
has no tag after ``` that nobody closed
  NeverClosed@9 outside; Closed@42 in "T" {b}
has no tag after ~~~ that nobody closed
  NeverClosed@9 outside; Closed@42 in "T" {b}
finds no tag in inline code after <!--
  Closed@34 outside {b}; Closed@69 in "T" {a}
reports no fence in an HTML comment with no tag
  Closed@15 outside {a}
refuses a fence in an HTML comment that a tag ends
  Closed@15 outside {a}
keeps a fence that hides an example in the block before it
  HidesExample@19 outside {a|@example}; NeverClosed@59 outside
finds a tag after the line that closes the fence, and none before
  NeverClosed@19 outside; Closed@29 outside {``` @param x}; NeverClosed@77 outside; Closed@96 in "T" {a}
finds no tag in a fence that nobody closed
  Closed@19 outside {a|@example}; TagNotSeen@33
`````

These 5 compare the number of readings:

````text
reads three backticks in a fence of four before ten thousand tags, closed
  3334 readings
reads three backticks in a fence of four before ten thousand tags, never closed
  3335 readings
reads backticks indented by four before ten thousand tags, closed
  2 readings
reads a closing line with two tags, repeated
  3334 readings
ends a part at the one line of ten thousand that closes the fence
  3336 readings
````

The coordinator tried the other two changes, and both tests pass with them:

- "finds what readFences finds on the page", in `read-comment-page`: replace each backtick of the page with a tilde, before it goes to either reader. Every page then still has a fence and a failed opening. A `TagNotSeen` fails the comparison.
- "decides each fence as the build recorded", in `generated-comments`: in `comment-plan.ts`, end the content of each fence with a line `last`. Write the fence that hides an example, its hidden opening line, and its closing line with tildes. TSDoc does not see a fence of tildes, or a fence after an extra space, so it sees a block tag in the code there. Write `@Word` in place of each block tag in the code of those fences.

With these changes, both tests failed on a copy that reports no hidden opening line. The second also failed on a copy that takes every tag as a block tag.

`decide-fence-problems` names every kind of problem. Give `TagNotSeen` a comment reading, and send it to `decideCommentFence`. In `tools/gates/lint.test.ts`, the coordinator added an import of `@microsoft/tsdoc` that passes in `src/format`, and one that fails in each of `src/domain`, `src/features`, and `src/harness`. An import of `@microsoft/tsdoc-config` in `src/format` fails too.

`readFences` may read at most ten times the length of a comment, for every test of this kind. This replaces the limit of twenty in ruling 11 of M1b, so remove `ruledBudget` from `comment-work.ts`, and change the label of the test that uses it. In the coordinator's copy, the most was 1.88 times the length. The search repeated groups of two lines from a list of 18, alone and with a third line from eight of them, 100 times each.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) and [M1b](m1b-read-comments.md#rules) apply. The implementer edits no document. The linter refuses `instanceof`, and `Schema.is(Schema.instanceOf(...))` passed it.

Before the implementation started, the coordinator added the package, its lockfile entry, and its name in `tools/gates/core-imports.rule.js`, installed it in the worktree, and ran every check. The implementer needs no file outside the worktree.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tests here.
- The five files named above are gone, and nothing imports them.
- The coordinator has repeated both searches of "Evidence" on the finished code, with at least 100,000 random comments, and compared the code of each example with TSDoc's. Before that, the coordinator has seen the random search fail on a copy of the code with the wrong program `sameMarks`.
- The coordinator has looked for random groups of lines whose reading time grows with the square of their number, and has compared each one with the time of TSDoc and of micromark alone.
- The coordinator has corrected M1b, M1b2, REVIEW.md, and ARCHITECTURE.md where this task makes them untrue, and the owner has accepted the edits.
