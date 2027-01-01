import {
  Array as Arr,
  Match,
  Number,
  Option,
  Order,
  pipe,
  String,
} from "effect"
import type { ContentLine, Fence, FenceReading } from "../domain/fence.ts"
import type { CommentText } from "./comment-text.ts"
import { lineOf } from "./comment-text.ts"
import { readFences } from "./markdown-fences.ts"
import { moveReading } from "./move-reading.ts"
import type { Ranges } from "./sorted-positions.ts"
import { hasPosition, isInRanges, positionsOf } from "./sorted-positions.ts"
import type { TsdocSpan } from "./tsdoc-fence.ts"

/**
 * Where a piece ends, and where the next one starts: at a tag, both are the
 * `@`; around a fence of TSDoc, the next piece starts on the line after it.
 */
interface Break {
  readonly stop: number
  readonly resume: number
}

/** A piece of the Markdown, from `start` up to `end`. */
interface Piece {
  readonly start: number
  readonly end: number
}

/** The content lines of a fence that has at least one. */
type Content = Arr.NonEmptyReadonlyArray<ContentLine>

/**
 * Each `@` that has only spaces or tabs before it on its line. The pattern
 * matches the `@` first, so the lookbehind runs only at an `@`, and scans the
 * spaces and tabs before it once.
 */
const atLineStart = /@(?<=(?:^|\n)[ \t]*@)/g

const byPosition = Order.mapInput(Order.Number, (each: Break) => each.stop)

/** The fences of a reading, closed or not, in the order of the reading. */
export const fencesOf = (
  readings: ReadonlyArray<FenceReading>,
): ReadonlyArray<Fence> => Arr.getSomes(Arr.map(readings, fenceIn))

/**
 * The ranges of the lines between the opening and the closing line of each
 * closed fence, from the start of the first content line up to the line
 * ending of the last one. The fences must not overlap, as those of one
 * reading do not.
 */
export const contentRanges = (
  comment: CommentText,
  fences: ReadonlyArray<Fence>,
): Ranges => {
  const contents = Arr.getSomes(Arr.map(fences, contentOf))
  const startOf = (lines: Content) =>
    lineOf(comment, Arr.headNonEmpty(lines).offset).start
  const endOf = (lines: Content) =>
    lineOf(comment, Arr.lastNonEmpty(lines).offset).end
  return { starts: Arr.map(contents, startOf), ends: Arr.map(contents, endOf) }
}

/**
 * The closed fences of the whole reading that TSDoc does not find, and that
 * do not start in a fence of TSDoc: the outer fences.
 */
export const outerFences = (
  whole: ReadonlyArray<Fence>,
  tsdoc: Ranges,
): ReadonlyArray<Fence> => {
  const isOuter = (fence: Fence) =>
    isClosed(fence) && !isInRanges(tsdoc, fence.offset)
  return Arr.filter(whole, isOuter)
}

/**
 * The readings of the pieces of the Markdown. The text is cut at the `@` of
 * each tag that has only spaces or tabs before it on its line, and each fence
 * of TSDoc is taken out, with the rest of the line of its closing marks, so
 * that text after those marks opens no fence. Nothing on a content line of an
 * outer fence is cut or taken out. Each piece is read as a page of its own,
 * and a reading that starts in a fence of TSDoc is left out.
 */
export const readPieces = (
  text: string,
  tags: ReadonlyArray<number>,
  spans: ReadonlyArray<TsdocSpan>,
  tsdoc: Ranges,
  outer: Ranges,
): ReadonlyArray<FenceReading> => {
  const lineStarts = positionsOf(text, atLineStart)
  const isCut = (position: number) =>
    hasPosition(lineStarts, position) && !isInRanges(outer, position)
  const isTakenOut = (span: TsdocSpan) => !isInRanges(outer, span.opening)
  const cuts = Arr.map(Arr.filter(tags, isCut), cutAt)
  const removals = Arr.map(Arr.filter(spans, isTakenOut), removalOf)
  const breaks = Arr.sort(Arr.appendAll(cuts, removals), byPosition)
  const isKept = (reading: FenceReading) => !isInRanges(tsdoc, reading.offset)
  const readingsOf = (piece: Piece) => readPiece(text, piece)
  return pipe(
    piecesOf(String.length(text), breaks),
    Arr.flatMap(readingsOf),
    Arr.filter(isKept),
  )
}

const fenceIn = (reading: FenceReading): Option.Option<Fence> =>
  Match.valueTags(reading, {
    Fence: Option.some,
    FailedOpening: () => Option.none(),
  })

/** The content lines of a closed fence, if it has any. */
const contentOf = (fence: Fence): Option.Option<Content> =>
  Match.valueTags(fence.closing, {
    Closed: ({ lines }) =>
      Arr.match(lines, { onEmpty: Option.none, onNonEmpty: Option.some }),
    Unclosed: () => Option.none(),
  })

/** Whether micromark found a closing line for the fence. */
const isClosed = (fence: Fence): boolean =>
  Match.valueTags(fence.closing, {
    Closed: () => true,
    Unclosed: () => false,
  })

/** A tag ends a piece at its `@`, and the next piece starts there. */
const cutAt = (position: number): Break => ({
  stop: position,
  resume: position,
})

/** A fence of TSDoc ends a piece, and the next starts on the next line. */
const removalOf = (span: TsdocSpan): Break => ({
  stop: span.opening,
  resume: span.after,
})

/** The pieces between the breaks, and after the last one. */
const piecesOf = (
  length: number,
  breaks: ReadonlyArray<Break>,
): ReadonlyArray<Piece> => {
  const step = (start: number, each: Break): readonly [number, Piece] => {
    const piece = { start, end: Number.max(start, each.stop) }
    return [Number.max(start, each.resume), piece]
  }
  const [last, pieces] = Arr.mapAccum(breaks, 0, step)
  return Arr.append(pieces, { start: last, end: length })
}

/** The readings of one piece, with offsets in the whole Markdown. */
const readPiece = (
  text: string,
  { start, end }: Piece,
): ReadonlyArray<FenceReading> => {
  const moved = (reading: FenceReading) =>
    moveReading(reading, (position) => position + start)
  return end > start
    ? Arr.map(readFences(String.slice(text, start, end)), moved)
    : Arr.empty()
}
