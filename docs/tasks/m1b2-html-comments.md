# M1b2: count a tag in an HTML comment

Ethan Kent, the owner of Snoot, approved this task for implementation on 2026-12-30.

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

[M1b4](m1b4-tsdoc-tags.md) later changed how Snoot reads fences in an HTML comment. A tag there still counts.

## Problem

As we first wrote [M1b](m1b-read-comments.md), a tag in an HTML comment is not a tag. Snoot looks for `<!--` before the tag, and also finds it in code. In this documentation comment, no HTML comment starts:

````text
/**
 * Write `<!--` to start a comment.
 *
 * @example Adding two numbers
 * ```ts
 * const sum = 1 + 2
 * ```
 *
 * Write `-->` to end it.
 */
````

Snoot takes `@example` as part of an HTML comment, passes over the fence, and reports no error. A `<!--` in a code fence or in an attribute does the same.

We first drafted a narrower rule for where an HTML comment starts. An agent that read the draft as its builder found seven more kinds of comment in which that rule loses an example. Snoot would need to find each HTML comment exactly as CommonMark does. Authors gain little from that. On 2026-12-30, the coordinator searched about 148,000 source files on one computer, and found no author who hides an example in this way.

## What to build

Remove the rule. A tag counts in an HTML comment as it does anywhere else, which is also what TSDoc does. In `src/format`, remove the code that only this rule uses, such as `openComment` and `hasCommentEnd` in `comment-tags.ts`, and correct the TSDoc that describes the rule. Do not add a rule in its place.

The other rules of M1b stay the same. These were the results in an HTML comment before M1b4:

| In `<!--` and `-->`, each on its own line | Result |
| --- | --- |
| `@example` and a `ts` fence | The fence is in an example, and Snoot checks it |
| A `ts` fence and no tag | Nothing, as before, because no reader sees the fence |
| A `ts` fence, and then `@param x` | A failed opening. The part ends at the tag, so the HTML comment in it has no end, and rule 2 of [M1a2](m1a2-lost-examples.md) refuses the fence |

Since M1b4, the `ts` fence in the last two rows is a closed fence outside an example, because TSDoc finds it. Snoot counts it and does not check it.

An author who wants to keep an example that does not work can write `ts ignore reason="..."` on its opening line.

## Rulings

1. Owner, 2026-12-30: a tag in an HTML comment counts. This replaces ruling 9 of M1b.
2. Owner, 2026-12-30: `readFences` may read twenty times the length of a comment. This is ruling 11 of M1b. The two comments in the tests below need more than ten.

## Tests

The rules for tests in [M1b](m1b-read-comments.md#tests) apply. Compare the whole result, with every offset. In this table, `@example T` has a closed `ts` fence under it. `-->` is on the last line of each comment, unless the row puts it somewhere else.

| Comment | Wrong program |
| --- | --- |
| `<!--` on its own line, `@example T`, `-->` on its own line, and then a second `ts` fence. Both fences are in the example `T` | The code before this task, and a program that ends the example at `-->` |
| `` `<!--` `` in inline code, and then `@example T` | The code before this task |
| A closed `html` fence with the content line `<!--`, and then `@example T` | The code before this task |
| `<a title="<!--">x</a>` on its own line, and then `@example T` | The code before this task |
| A closed `html` fence with the content lines `<!--` and `@example no`, and then `@example T` | Finds every tag after `<!--`, even in a fence |
| `<!--`, then `` ` @example no ` `` in inline code, a `ts` fence, and then `@example T`. The first fence is a failed opening outside an example | Finds every tag after `<!--`, even in inline code |
| `@example T`, then `<!--`, `@param x`, and `-->`, each on its own line, and then a second `ts` fence. The second fence is outside an example | The code before this task |
| `<!--`, a `ts` fence, and no tag | Reports a fence that no reader sees |
| `<!--`, a `ts` fence, and then `@param x` | Reports nothing |

The first row uses the comment of the M1b test that finds no tag in an HTML comment, and replaces that test. The test of M1b with `<!--` and no `-->` after it stays as it is. The row with no tag passes before this task, so the implementer shows with a wrong program that it can fail.

Count the characters that `readFences` reads for each of the two comments in [REVIEW.md](../../REVIEW.md#implementation-of-the-comment-task). Repeat the lines 200 times, without a star before each line, between `/**` and `*/`. The limit is twenty times the length of the comment. The other tests of this kind keep their limit of ten, so this needs a second constant in `test/format/comment-work.ts`. The code before this task passes these two tests, and the implementer shows with a wrong program that each can fail.

Those two comments have no `<!--`. Add a third test of this kind, with the limit of ten: `<!--`, then 10,000 lines of `@example T`, and then `-->`. The wrong program gives `readFences` the text from `<!--` up to each tag.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) and [M1b](m1b-read-comments.md#rules) apply. The implementer edits no document. The coordinator makes the edits to documents that the last section lists. Remove no other test.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tests here.
- `rg "openComment|hasCommentEnd" src` finds nothing.
- The coordinator has compared the code with a separate version of the rules on at least 200,000 random comments, and found no difference. The comparison covers every field of the result of `readComment`, with every offset, and the decision for each fence. At least 20,000 of the comments have a block tag between `<!--` and `-->`. The random comments also have `<!--` in inline code, in a fence, and in an attribute, and mixed line endings. The coordinator records the seeds, what the random comments vary, and what the script has in common with the code. Both use `readFences`, so the comparison cannot find a mistake in `readFences`.
- Before that, the coordinator has run the comparison on the code with the old rule, and seen it find differences.
- The coordinator has compared the code with TSDoc 0.17.1 as in M1b. This compares only the titles of the examples that have a fence. Each difference comes from ruling 5, 7, or 10 of M1b, and none comes from a tag in an HTML comment. The random comments have no fence that an HTML comment hides after the tag. TSDoc counts such a fence, and Snoot does not, because no reader sees it. The coordinator records the seed, and counts the comments and the examples for each kind of difference.
- The coordinator has corrected these parts of M1b: the rule on HTML comments, ruling 9, the row of the test table for a tag in an HTML comment, and the mention of ruling 9 under "Done when". The coordinator has also removed the open points in REVIEW.md that this task closes.
- The owner has accepted the edits to the documents, and the coordinator has updated `docs/reviews.json`, before the last run of `bun run verify`. REVIEW.md has had all the review rounds that the skill allows, so the coordinator asks the owner before another one.
