# M1b2: count a tag in an HTML comment

The owner decides what Snoot does. The coordinator runs Tarlatan, the tool that starts each agent. The implementer writes the code.

## Problem

In [M1b](m1b-read-comments.md), a tag in an HTML comment is not a tag. Snoot looks for `<!--` before the tag, and also finds it in code. In this documentation comment, no HTML comment starts:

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

The other rules of M1b stay the same. These are the results in an HTML comment:

| In `<!--` and `-->`, each on its own line | Result |
| --- | --- |
| `@example` and a `ts` fence | The fence is in an example, and Snoot checks it |
| A `ts` fence and no tag | Nothing, as before, because no reader sees the fence |
| A `ts` fence, and then `@param x` | A failed opening. The part ends at the tag, so the HTML comment in it has no end, and rule 2 of [M1a2](m1a2-lost-examples.md) refuses the fence |

An author who wants to keep an example that does not work can write `ts ignore reason="..."` on its opening line.

## Rulings

1. Owner, 2026-12-30: a tag in an HTML comment counts. This replaces ruling 9 of M1b.
2. Owner, 2026-12-30: `readFences` may read twenty times the length of a comment. This is ruling 11 of M1b. The two comments in the tests below need more than ten.

## Tests

The rules for tests in [M1b](m1b-read-comments.md#tests) apply. Compare the whole result, with every offset. `@example T` has a closed `ts` fence under it, and `-->` is on the last line of each comment.

| Comment | Wrong program |
| --- | --- |
| `<!--` on its own line, and then `@example T` | The code before this task |
| `` `<!--` `` in inline code, and then `@example T` | The code before this task |
| A closed `html` fence with the content line `<!--`, and then `@example T` | The code before this task |
| `<!--`, a `ts` fence, and no tag | Reports a fence that no reader sees |
| `<!--`, a `ts` fence, and then `@param x` | Reports nothing |

The first row replaces the test of M1b that finds no tag in an HTML comment. The test of M1b with `<!--` and no `-->` after it stays as it is. The fourth row passes before this task, so the implementer shows with a wrong program that it can fail.

Count the characters that `readFences` reads for each of the two comments in [REVIEW.md](../../REVIEW.md#implementation-of-the-comment-task). Repeat the lines 200 times, without a star before each line, between `/**` and `*/`. The limit is twenty times the length of the comment. The other tests of this kind keep their limit of ten, so this needs a second constant in `test/format/comment-work.ts`. The code before this task passes these two tests, and the implementer shows with a wrong program that each can fail.

## Rules

The rules of [M1a](m1a-find-fences.md#rules) and [M1b](m1b-read-comments.md#rules) apply. Remove no other test.

## Done when

- The conditions of [M1a](m1a-find-fences.md#done-when) are met for the tests here.
- `rg "openComment|hasCommentEnd" src` finds nothing.
- The coordinator has compared the code with a separate version of the rules on at least 200,000 random comments with `<!--` and `-->` in them. Before that, the coordinator puts the old rule back in a copy, and sees that the comparison finds it.
- The coordinator has compared the code with TSDoc 0.17.1 as in M1b. An HTML comment no longer makes a difference between the two lists of titles.
- The coordinator has corrected the rule and ruling 9 in M1b, and the open points in REVIEW.md that this task closes.
