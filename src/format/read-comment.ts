import { Array as Arr, Number, Option, String } from "effect"
import type { CommentBlock, CommentReading } from "../domain/comment-reading.ts"
import type { FenceReading, Offset } from "../domain/fence.ts"
import type { Part } from "./comment-parts.ts"
import { splitParts } from "./comment-parts.ts"
import type { Tag } from "./comment-tags.ts"
import { findTags } from "./comment-tags.ts"
import type { CommentText } from "./comment-text.ts"
import {
  bodyStart,
  commentBody,
  commentText,
  fileOffset,
} from "./comment-text.ts"
import type { FenceLine } from "./fence-line.ts"
import { readOpening } from "./fence-line.ts"
import { moveReading } from "./move-reading.ts"

/** The text after an `@example` tag on its line, and where it starts. */
interface TagRest {
  readonly from: number
  readonly text: string
}

/** The first character of a title: neither a space nor a tab. */
const titleStart = /[^ \t]/

/**
 * The last character of a title. Only the last character that is neither a
 * space nor a tab has nothing but spaces and tabs after it. The lookahead
 * scans each run of spaces and tabs once, from the character before it.
 */
const titleEnd = /[^ \t](?=[ \t]*$)/

/**
 * Finds the code fences and the failed openings of one documentation
 * comment, as TSDoc and CommonMark read it, in the order of the comment.
 *
 * `text` runs from `/**` to `*\/`, and `offset` is its position in the file.
 * Every offset in the result is a position in the file. The result is
 * `Option.none()` if the text is not one whole documentation comment.
 *
 * The comment loses `/**`, `*\/`, and the stars at the starts of its lines,
 * as `commentText` in `comment-text.ts` says. Its block tags split it into
 * parts, each read as a Markdown page of its own, so that a list or an HTML
 * block before a tag does not change how the fences after it are read.
 * `splitParts` in `comment-parts.ts` says which tags count. A reading in a
 * part of `@example` is in that example, whose title is the rest of the
 * tag's line, up to a later tag on the line, without spaces and tabs around
 * it. If the rest of the line starts with an opening line of a TypeScript
 * fence, the example has no title, and the result has that line.
 */
export const readComment = (
  text: string,
  offset: Offset,
): Option.Option<ReadonlyArray<CommentReading>> =>
  Option.map(commentBody(text), (body) => readBody(body, offset + bodyStart))

const readBody = (
  body: string,
  bodyOffset: Offset,
): ReadonlyArray<CommentReading> => {
  const comment = commentText(body, bodyOffset)
  const parts = splitParts(comment.text, findTags(comment))
  return Arr.flatMap(parts, (part) => readingsOf(comment, part))
}

/** The readings of one part, after an opening line on its tag's line. */
const readingsOf = (
  comment: CommentText,
  part: Part,
): ReadonlyArray<CommentReading> => {
  const toFile = (position: number) => fileOffset(comment, position)
  const rest = restOfTagLine(comment, part)
  const opening = Option.flatMap(rest, openingOnTagLine)
  const block = blockOf(rest, Option.isSome(opening))
  const onTagLine = (at: number): CommentReading => ({
    _tag: "OpeningOnTagLine",
    offset: toFile(at),
  })
  const inBlock = (reading: FenceReading): CommentReading => ({
    _tag: "CommentFence",
    reading: moveReading(reading, toFile),
    block,
  })
  const first = Option.toArray(Option.map(opening, onTagLine))
  return Arr.appendAll(first, Arr.map(part.readings, inBlock))
}

/** The rest of the line of an `@example` tag, up to a later tag on it. */
const restOfTagLine = (
  comment: CommentText,
  part: Part,
): Option.Option<TagRest> => {
  const restOf = ({ end, lineEnd }: Tag): TagRest => ({
    from: end,
    text: String.slice(comment.text, end, Number.min(lineEnd, part.end)),
  })
  const isExample = (tag: Tag) => tag.isExample
  return Option.map(Option.filter(part.tag, isExample), restOf)
}

/** The first backtick or tilde of an opening line that starts the rest. */
const openingOnTagLine = (rest: TagRest): Option.Option<number> => {
  const firstMark = (opening: FenceLine) =>
    rest.from + String.length(opening.prefix)
  return Option.map(readOpening(rest.text), firstMark)
}

/** An example has the trimmed rest of its line as its title, if any. */
const blockOf = (
  rest: Option.Option<TagRest>,
  hasOpening: boolean,
): CommentBlock => {
  const example = ({ text }: TagRest): CommentBlock => ({
    _tag: "InExample",
    title: hasOpening ? Option.none() : titleOf(text),
  })
  return Option.match(rest, {
    onNone: () => ({ _tag: "OutsideExample" }),
    onSome: example,
  })
}

/** The text without the spaces and tabs around it, unless nothing is left. */
const titleOf = (text: string): Option.Option<string> => {
  const first = String.search(text, titleStart)
  const last = String.search(text, titleEnd)
  const between = (from: number, to: number) => String.slice(text, from, to + 1)
  return Option.zipWith(first, last, between)
}
