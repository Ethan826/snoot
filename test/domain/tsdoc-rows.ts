import type { CommentReading } from "../../src/domain/comment-reading.ts"
import { fence, line, word } from "./readings.ts"

/**
 * One entry of the results of the task that reads a comment as TSDoc does:
 * the lines of a comment, each written after ` * `, between `/**` and ` *\/`
 * on lines of their own, and joined with `ending`, LF if it has none. The
 * offsets count from the start of the comment. `decisions` gives, for each
 * reading, `Checked` for a selected fence, `Passed` for one that Snoot
 * passes over, or the problems of a refusal, and its offset. `wrong` names
 * the wrong programs that give another result.
 */
export interface Row {
  readonly lines: ReadonlyArray<string>
  readonly ending?: string
  readonly readings: ReadonlyArray<CommentReading>
  readonly decisions: ReadonlyArray<string>
  readonly wrong: string
}

/**
 * A closed `ts` fence with one content line, in a comment with LF or a lone
 * CR: the word is 3 after the marks, and the line 9 after them.
 */
export const tsFence = (offset: number, text = "a") =>
  fence(offset, [word("ts", offset + 3)], [line(text, offset + 9)])
