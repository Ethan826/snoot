import { Option } from "effect"
import type { CommentReading } from "../../src/domain/comment-reading.ts"
import type { FenceReading } from "../../src/domain/fence.ts"

/** A reading in an `@example` block, with the title if it has one. */
export const inExample = (
  reading: FenceReading,
  title?: string,
): CommentReading => ({
  _tag: "CommentFence",
  reading,
  block: { _tag: "InExample", title: Option.fromUndefinedOr(title) },
})

/** A reading outside every `@example` block. */
export const outside = (reading: FenceReading): CommentReading => ({
  _tag: "CommentFence",
  reading,
  block: { _tag: "OutsideExample" },
})

/** An opening line on the line of `@example`, at its first mark. */
export const onTagLine = (offset: number): CommentReading => ({
  _tag: "OpeningOnTagLine",
  offset,
})

/** A line that starts with `@example`, where TSDoc sees no tag, at its `@`. */
export const tagNotSeen = (offset: number): CommentReading => ({
  _tag: "TagNotSeen",
  offset,
})

/** The offset in the file where each comment of the tests starts. */
export const commentStart = 100

/** The lines of a comment, joined with one line ending. */
export const commentOf = (lines: ReadonlyArray<string>, ending = "\n") =>
  lines.join(ending)
