import { Array as Arr, Match, Option, Order } from "effect"
import type { CommentReading } from "../domain/comment-reading.ts"
import type { Fence, FenceReading, Offset } from "../domain/fence.ts"
import type { MarkdownTag, TagBlock } from "./comment-blocks.ts"
import { blockAt, positionOf, tagBlocks, unseenTags } from "./comment-blocks.ts"
import { withHidden } from "./comment-hidden.ts"
import {
  contentRanges,
  fencesOf,
  outerFences,
  readPieces,
} from "./comment-pieces.ts"
import type { CommentText } from "./comment-text.ts"
import {
  bodyStart,
  commentBody,
  commentText,
  fileOffset,
  lineOf,
  markdownOffset,
  nextLineStart,
} from "./comment-text.ts"
import { readFences } from "./markdown-fences.ts"
import { moveReading } from "./move-reading.ts"
import type { Ranges } from "./sorted-positions.ts"
import type { TsdocSpan } from "./tsdoc-fence.ts"
import { readTsdocFence } from "./tsdoc-fence.ts"
import type { TsdocFence, TsdocMarks, TsdocTag } from "./tsdoc-marks.ts"
import { readTsdocMarks } from "./tsdoc-marks.ts"

/** What TSDoc found, with positions in the Markdown of the comment. */
interface Found {
  readonly tags: ReadonlyArray<MarkdownTag>
  readonly starts: ReadonlyArray<number>
  readonly spans: ReadonlyArray<TsdocSpan>
}

/**
 * Finds the code fences and the failed openings of one documentation
 * comment, as TSDoc and CommonMark read it, in the order of the comment.
 *
 * `text` runs from `/**` to `*\/`, and `offset` is its position in the file.
 * Every offset in the result is a position in the file. The result is
 * `Option.none()` if the text is not one whole documentation comment.
 *
 * TSDoc's parser finds the block tags and the fences of backticks; see
 * `readTsdocMarks`. Each fence of TSDoc is a closed fence; see
 * `readTsdocFence`. micromark reads the rest of the Markdown, in pieces that
 * start at the tags that start a line, so that a list or an HTML block
 * before such a tag does not change how the fences after it are read; see
 * `readPieces`. A fence or a failed opening belongs to the block of the last
 * tag before it, which is an example if that tag is `@example`. A line that
 * starts with `@example` where TSDoc sees no tag is in the result too; see
 * `unseenTags`.
 *
 * If TSDoc's parser throws, the error is not caught, because a caught error
 * could hide an example.
 */
export const readComment = (
  text: string,
  offset: Offset,
): Option.Option<ReadonlyArray<CommentReading>> => {
  const readBody = (body: string) => {
    const comment = commentText(body, offset + bodyStart)
    const found = inMarkdown(comment, offset, readTsdocMarks(text))
    const inFile = (reading: CommentReading) => toFile(comment, reading)
    return Arr.map(readAll(comment, found), inFile)
  }
  return Option.map(commentBody(text), readBody)
}

/** The positions of what TSDoc found, in the Markdown of the comment. */
const inMarkdown = (
  comment: CommentText,
  offset: Offset,
  marks: TsdocMarks,
): Found => {
  const toMarkdown = (position: number) =>
    markdownOffset(comment, offset + position)
  const spanOf = (fence: TsdocFence): TsdocSpan => {
    const end = toMarkdown(fence.end)
    return {
      opening: toMarkdown(fence.opening),
      end,
      closingLine: lineOf(comment, toMarkdown(fence.closing)).start,
      after: nextLineStart(comment, end),
    }
  }
  const tagOf = (tag: TsdocTag): MarkdownTag => ({
    ...tag,
    position: toMarkdown(tag.position),
  })
  const tags = Arr.map(marks.tags, tagOf)
  return {
    tags,
    starts: Arr.map(tags, positionOf),
    spans: Arr.map(marks.fences, spanOf),
  }
}

/** Every reading of the comment, with positions in its Markdown, in order. */
const readAll = (
  comment: CommentText,
  found: Found,
): ReadonlyArray<CommentReading> => {
  const whole = fencesOf(readFences(comment.text))
  const blocks = tagBlocks(comment, found.tags)
  const inBlock = (reading: FenceReading): CommentReading => ({
    _tag: "CommentFence",
    reading,
    block: blockAt(blocks, found.starts, reading.offset),
  })
  const content = contentRanges(comment, whole)
  const readings = [
    Arr.map(fenceReadings(comment, found, whole), inBlock),
    Arr.getSomes(Arr.map(blocks, onTagLine)),
    Arr.map(unseenTags(comment.text, found.starts, content), unseen),
  ]
  return Arr.sort(Arr.flatten(readings), Order.mapInput(Order.Number, placeOf))
}

/**
 * The fences of TSDoc and the readings of the pieces, each with the hidden
 * opening lines that count. `whole` is the reading of the whole Markdown.
 */
const fenceReadings = (
  comment: CommentText,
  { starts, spans }: Found,
  whole: ReadonlyArray<Fence>,
): ReadonlyArray<FenceReading> => {
  const { text } = comment
  const tsdoc = rangesOf(spans)
  const outer = contentRanges(comment, outerFences(whole, tsdoc))
  const pieces = readPieces(text, starts, spans, tsdoc, outer)
  const tsdocFences = Arr.map(spans, (span) => readTsdocFence(text, span))
  const hidden = withHidden(whole, tsdocFences, pieces)
  return Arr.appendAll(hidden.tsdoc, hidden.pieces)
}

/** The ranges of the fences of TSDoc, from the opening marks to the end. */
const rangesOf = (spans: ReadonlyArray<TsdocSpan>): Ranges => ({
  starts: Arr.map(spans, (span) => span.opening),
  ends: Arr.map(spans, (span) => span.end),
})

const onTagLine = (tag: TagBlock): Option.Option<CommentReading> =>
  Option.map(tag.opening, (offset) => ({ _tag: "OpeningOnTagLine", offset }))

const unseen = (offset: number): CommentReading => ({
  _tag: "TagNotSeen",
  offset,
})

/** Where a reading is in the comment, for the order of the readings. */
const placeOf = (reading: CommentReading): number =>
  Match.valueTags(reading, {
    CommentFence: ({ reading: fence }) => fence.offset,
    OpeningOnTagLine: ({ offset }) => offset,
    TagNotSeen: ({ offset }) => offset,
  })

/** The same reading, with each position in the file. */
const toFile = (
  comment: CommentText,
  reading: CommentReading,
): CommentReading => {
  const move = (position: number) => fileOffset(comment, position)
  return Match.valueTags(reading, {
    CommentFence: (fence): CommentReading => ({
      ...fence,
      reading: moveReading(fence.reading, move),
    }),
    OpeningOnTagLine: ({ offset }): CommentReading => ({
      _tag: "OpeningOnTagLine",
      offset: move(offset),
    }),
    TagNotSeen: ({ offset }) => unseen(move(offset)),
  })
}
