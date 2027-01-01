import { Schema } from "effect"
import { FenceReading, Offset } from "./fence.ts"

/**
 * The title of an `@example` block: the text after the tag on its line,
 * without the spaces and tabs around it. It is never empty, never starts or
 * ends with a space or a tab, and holds no line ending.
 */
export const ExampleTitle = Schema.String.check(
  Schema.isPattern(/^[^ \t\r\n](?:[^\r\n]*[^ \t\r\n])?$/),
)

/** The title of an example. See {@link ExampleTitle}. */
export type ExampleTitle = typeof ExampleTitle.Type

/** A place in a comment outside every `@example` block. */
export const OutsideExample = Schema.TaggedStruct("OutsideExample", {})

/** A place in an `@example` block, with the title of the block if any. */
export const InExample = Schema.TaggedStruct("InExample", {
  title: Schema.Option(ExampleTitle),
})

/** Whether a reading is in an `@example` block. */
export const CommentBlock = Schema.Union([OutsideExample, InExample])

/** Whether a reading is in an example. See {@link CommentBlock}. */
export type CommentBlock = typeof CommentBlock.Type

/**
 * A fence or a failed opening in a documentation comment, and the block it
 * is in. Every offset is a position in the file, counted in UTF-16 units.
 */
export const CommentFence = Schema.TaggedStruct("CommentFence", {
  reading: FenceReading,
  block: CommentBlock,
})

/** A fence or a failed opening of a comment. See {@link CommentFence}. */
export type CommentFence = typeof CommentFence.Type

/**
 * An opening line of a TypeScript fence on the line of `@example`, after the
 * tag and perhaps spaces or tabs, as in `@example ```ts`. Markdown reads the
 * line as text, so the example would be lost. The offset is the position in
 * the file of its first backtick or tilde.
 */
export const OpeningOnTagLine = Schema.TaggedStruct("OpeningOnTagLine", {
  offset: Offset,
})

/** An opening line on the line of the tag. See {@link OpeningOnTagLine}. */
export type OpeningOnTagLine = typeof OpeningOnTagLine.Type

/**
 * A line that starts with `@example`, after only whitespace, in upper or
 * lower case, and then whitespace or the end of the line, where TSDoc sees
 * no tag, outside the content lines of every closed fence. Whitespace is any
 * character of `\s` of JavaScript, such as a nonbreaking space, which hides
 * the tag from TSDoc. An example there would be lost. The offset is the
 * position in the file of its `@`.
 */
export const TagNotSeen = Schema.TaggedStruct("TagNotSeen", { offset: Offset })

/** A tag that TSDoc does not see. See {@link TagNotSeen}. */
export type TagNotSeen = typeof TagNotSeen.Type

/** What reading a documentation comment finds at one place. */
export const CommentReading = Schema.Union([
  CommentFence,
  OpeningOnTagLine,
  TagNotSeen,
])

/** One result of reading a comment. See {@link CommentReading}. */
export type CommentReading = typeof CommentReading.Type
