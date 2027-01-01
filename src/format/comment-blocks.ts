import { Array as Arr, Number, Option, String } from "effect"
import type { CommentBlock } from "../domain/comment-reading.ts"
import type { CommentText } from "./comment-text.ts"
import { lineOf } from "./comment-text.ts"
import type { FenceLine } from "./fence-line.ts"
import { readOpening } from "./fence-line.ts"
import type { Ranges } from "./sorted-positions.ts"
import {
  countBefore,
  hasPosition,
  isInRanges,
  positionsOf,
} from "./sorted-positions.ts"

/** A block tag that TSDoc sees, at its `@` in the Markdown of the comment. */
export interface MarkdownTag {
  readonly position: number
  readonly isExample: boolean
}

/**
 * The block that a tag starts, and the first mark of an opening line that
 * starts the rest of the line of an `@example`.
 */
export interface TagBlock {
  readonly block: CommentBlock
  readonly opening: Option.Option<number>
}

/** The text after an `@example` tag on its line, and where it starts. */
interface TagRest {
  readonly from: number
  readonly text: string
}

const exampleLength = String.length("@example")

/** The first character of a title: neither a space nor a tab. */
const titleStart = /[^ \t]/

/**
 * The last character of a title. Only the last character that is neither a
 * space nor a tab has nothing but spaces and tabs after it. The lookahead
 * scans each run of spaces and tabs once, from the character before it.
 */
const titleEnd = /[^ \t](?=[ \t]*$)/

/**
 * `@example` in any case, with only whitespace before it on its line, and
 * whitespace or the end of the text after it. Whitespace is any character of
 * `\s` of JavaScript, so a line ending after the name counts too. The
 * pattern matches the `@` first, so the lookbehind runs only at an `@`. The
 * lookbehind does not cross LF, so it reads at most the line of the `@`, and
 * the time cannot grow with the square of the length. A CR ends a line only
 * before LF here, since `commentText` turns each lone CR into LF.
 */
const exampleAtLineStart = /@(?<=(?:^|\n)[^\S\n]*@)example(?=\s|$)/gi

const outsideExample: CommentBlock = { _tag: "OutsideExample" }

/** The block of a tag other than `@example`. */
const otherBlock: TagBlock = { block: outsideExample, opening: Option.none() }

/**
 * The block of each tag. An `@example` has as its title the rest of its
 * line, up to the next block tag on the line, without the spaces and tabs
 * around it, if anything is left. If that rest starts with an opening line
 * of a TypeScript fence, the example has no title, and the tag has the
 * offset of the first backtick or tilde of that line.
 */
export const tagBlocks = (
  comment: CommentText,
  tags: ReadonlyArray<MarkdownTag>,
): ReadonlyArray<TagBlock> => {
  const nexts = Arr.append(
    Arr.map(Arr.drop(tags, 1), positionOf),
    String.length(comment.text),
  )
  const blockOf = (tag: MarkdownTag, next: number) =>
    tag.isExample ? exampleBlock(comment, tag.position, next) : otherBlock
  return Arr.zipWith(tags, nexts, blockOf)
}

/** The position of the `@` of a tag. */
export const positionOf = (tag: MarkdownTag): number => tag.position

/** The block that holds a position: that of the last tag before it. */
export const blockAt = (
  blocks: ReadonlyArray<TagBlock>,
  starts: ReadonlyArray<number>,
  position: number,
): CommentBlock =>
  Option.match(Arr.get(blocks, countBefore(starts, position) - 1), {
    onNone: () => outsideExample,
    onSome: (tag) => tag.block,
  })

/**
 * The `@` of each line that starts with `@example` where TSDoc sees no tag,
 * outside the content lines of the closed fences of the whole comment. The
 * line may have any whitespace before the `@`, and any whitespace or the end
 * of the line after the name, as `exampleAtLineStart` says.
 */
export const unseenTags = (
  text: string,
  starts: ReadonlyArray<number>,
  content: Ranges,
): ReadonlyArray<number> => {
  const isUnseen = (position: number) =>
    !hasPosition(starts, position) && !isInRanges(content, position)
  return Arr.filter(positionsOf(text, exampleAtLineStart), isUnseen)
}

/** The block of `@example` at `position`, whose line ends at `next` or before. */
const exampleBlock = (
  comment: CommentText,
  position: number,
  next: number,
): TagBlock => {
  const from = position + exampleLength
  const to = Number.min(lineOf(comment, position).end, next)
  const rest: TagRest = { from, text: String.slice(comment.text, from, to) }
  const opening = openingOnTagLine(rest)
  const title = Option.isSome(opening) ? Option.none() : titleOf(rest.text)
  return { block: { _tag: "InExample", title }, opening }
}

/** The first backtick or tilde of an opening line that starts the rest. */
const openingOnTagLine = (rest: TagRest): Option.Option<number> => {
  const firstMark = (opening: FenceLine) =>
    rest.from + String.length(opening.prefix)
  return Option.map(readOpening(rest.text), firstMark)
}

/** The text without the spaces and tabs around it, unless nothing is left. */
const titleOf = (text: string): Option.Option<string> => {
  const first = String.search(text, titleStart)
  const last = String.search(text, titleEnd)
  const between = (from: number, to: number) => String.slice(text, from, to + 1)
  return Option.zipWith(first, last, between)
}
