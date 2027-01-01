import { inExample } from "./comment-readings.ts"
import { fence, line, word } from "./readings.ts"

/**
 * The reading of an example with the title `T`, in a comment that starts at
 * offset 100 of its file, whose opening line is three backticks, `ts` and one
 * whitespace character, and whose one content line is `a`. The marks are at
 * 121, `ts` at 124, and the content of the line `a` at 131.
 *
 * The test of `readComment` expects it for each whitespace character, and
 * the test of `decideCommentFence` decides it, so the two tests together say
 * what Snoot decides about such a comment.
 */
export const tsBeforeWhitespace = inExample(
  fence(121, [word("ts", 124)], [line("a", 131)]),
  "T",
)
