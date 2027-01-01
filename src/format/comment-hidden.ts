import { Array as Arr, Match, Option, Order } from "effect"
import type { Closed, Fence, FenceReading, Unclosed } from "../domain/fence.ts"
import { fencesOf } from "./comment-pieces.ts"
import { countBefore, hasPosition } from "./sorted-positions.ts"

/** The fences of TSDoc and the readings of the pieces, with hidden lines. */
export interface Hidden {
  readonly tsdoc: ReadonlyArray<Fence>
  readonly pieces: ReadonlyArray<FenceReading>
}

/**
 * Gives each fence the hidden opening lines that count. A fence of TSDoc
 * hides the lines that the fence of the whole reading at its offset hides,
 * if there is one, since the content that micromark read there is what a
 * reader of the page sees. A fence of a piece keeps those that micromark
 * found in the piece. A hidden opening line counts only if no fence of TSDoc
 * and no fence of a piece starts at its offset, since that line then opens a
 * fence that Snoot reads.
 */
export const withHidden = (
  whole: ReadonlyArray<Fence>,
  tsdoc: ReadonlyArray<Fence>,
  pieces: ReadonlyArray<FenceReading>,
): Hidden => {
  const starts = Arr.sort(
    Arr.map(Arr.appendAll(tsdoc, fencesOf(pieces)), offsetOf),
    Order.Number,
  )
  const counts = (offset: number) => !hasPosition(starts, offset)
  const wholeStarts = Arr.map(whole, offsetOf)
  const hiddenBy = (fence: Fence) =>
    Option.match(fenceAt(whole, wholeStarts, fence.offset), {
      onNone: () => Arr.empty<number>(),
      onSome: hiddenOf,
    })
  const inTsdoc = (fence: Fence) =>
    withLines(fence, Arr.filter(hiddenBy(fence), counts))
  const inPiece = (reading: FenceReading) =>
    Match.valueTags(reading, {
      Fence: (fence): FenceReading =>
        withLines(fence, Arr.filter(hiddenOf(fence), counts)),
      FailedOpening: (failed): FenceReading => failed,
    })
  return { tsdoc: Arr.map(tsdoc, inTsdoc), pieces: Arr.map(pieces, inPiece) }
}

const offsetOf = (fence: Fence): number => fence.offset

/** The fence of a reading that starts at the offset, if any. */
const fenceAt = (
  fences: ReadonlyArray<Fence>,
  starts: ReadonlyArray<number>,
  offset: number,
): Option.Option<Fence> =>
  Option.filter(
    Arr.get(fences, countBefore(starts, offset)),
    (fence) => fence.offset === offset,
  )

const hiddenOf = (fence: Fence): ReadonlyArray<number> =>
  Match.valueTags(fence.closing, {
    Closed: ({ hiddenOpenings }) => hiddenOpenings,
    Unclosed: () => Arr.empty(),
  })

/** The fence with these hidden opening lines, if it is closed. */
const withLines = (fence: Fence, hidden: ReadonlyArray<number>): Fence => {
  const closing = Match.valueTags(fence.closing, {
    Closed: (closed): Closed | Unclosed => ({
      ...closed,
      hiddenOpenings: hidden,
    }),
    Unclosed: (unclosed): Closed | Unclosed => unclosed,
  })
  return { ...fence, closing }
}
