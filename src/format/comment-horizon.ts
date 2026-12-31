import {
  Array as Arr,
  Iterable,
  Match,
  Number,
  Option,
  pipe,
  Predicate,
  String,
} from "effect"
import type { Closed, Fence, FenceReading } from "../domain/fence.ts"
import { readFences } from "./markdown-fences.ts"
import { moveReading } from "./move-reading.ts"
import { countBefore } from "./sorted-positions.ts"

/**
 * What `readFences` found in the text of a part from its start up to `end`,
 * with offsets in the Markdown of the whole comment. A later tag before `end`
 * can often be decided from it, without reading the part again.
 */
export interface Horizon {
  readonly end: number
  readonly readings: ReadonlyArray<FenceReading>
  readonly fences: ReadonlyArray<Fence>
  /** The offset of each fence, in order, for searches. */
  readonly starts: ReadonlyArray<number>
  readonly firstUnclosed: Option.Option<Fence>
}

/** Each longer reading takes twice as much text as the one before. */
const growth = 2

const isUnclosedClosing = Predicate.isTagged("Unclosed")

/** Whether CommonMark found no closing line for the fence. */
export const isUnclosed = (fence: Fence): boolean =>
  isUnclosedClosing(fence.closing)

/** The reading, if it is a fence. */
const fenceIn = (reading: FenceReading): Option.Option<Fence> =>
  Match.valueTags(reading, {
    Fence: Option.some,
    FailedOpening: () => Option.none(),
  })

/**
 * Reads the Markdown from `start` up to `end` as a page of its own, and gives
 * every offset in the Markdown of the whole comment.
 */
export const readSpan = (text: string, start: number, end: number): Horizon =>
  readPage(String.slice(text, start, end), start)

/** Where the text of a line is replaced by spaces: from `from` up to `to`. */
export interface Blank {
  readonly from: number
  readonly to: number
}

/**
 * Reads the Markdown from `start` up to `end` as `readSpan` does, with the
 * text of each blank replaced by as many spaces. The blanks are in order, do
 * not overlap, and each ends within its line, so every offset keeps its
 * place, and the work grows with the length of the span.
 */
export const readBlanked = (
  text: string,
  start: number,
  end: number,
  blanks: ReadonlyArray<Blank>,
): Horizon => {
  const froms = Arr.prepend(
    Arr.map(blanks, (blank) => blank.to),
    start,
  )
  const tos = Arr.append(
    Arr.map(blanks, (blank) => blank.from),
    end,
  )
  const kept = Arr.map(Arr.zip(froms, tos), ([from, to]) =>
    String.slice(text, from, to),
  )
  const spaces = Arr.append(Arr.map(blanks, spacesFor), String.empty)
  const pieces = Arr.flatMap(Arr.zip(kept, spaces), ([each, blank]) => [
    each,
    blank,
  ])
  return readPage(Arr.join(pieces, String.empty), start)
}

/** As many spaces as the blank has characters. */
const spacesFor = (blank: Blank): string =>
  String.repeat(" ", blank.to - blank.from)

/** Reads a span whose text is given, and moves its offsets by `start`. */
const readPage = (page: string, start: number): Horizon => {
  const moveBy = (position: number) => position + start
  const moveEach = (each: FenceReading) => moveReading(each, moveBy)
  const readings = Arr.map(readFences(page), moveEach)
  const fences = Arr.getSomes(Arr.map(readings, fenceIn))
  return {
    end: start + String.length(page),
    readings,
    fences,
    starts: Arr.map(fences, (fence) => fence.offset),
    firstUnclosed: Arr.findFirst(fences, isUnclosed),
  }
}

/** The fence of the reading that starts at an offset, if there is one. */
export const fenceAt = (
  horizon: Horizon,
  offset: number,
): Option.Option<Fence> =>
  Option.filter(
    Arr.get(horizon.fences, countBefore(horizon.starts, offset)),
    (fence) => fence.offset === offset,
  )

/**
 * The offset of the last line inside a fence: its last content line, or its
 * opening line if it has none. A fence with no closing line goes on to the
 * end of what was read.
 */
export const lastInside = (fence: Fence): Option.Option<number> => {
  const lastLine = ({ lines }: Closed) =>
    pipe(
      Arr.last(lines),
      Option.map((line) => line.offset),
      Option.orElse(() => Option.some(fence.offset)),
    )
  return Match.valueTags(fence.closing, {
    Closed: lastLine,
    Unclosed: () => Option.none(),
  })
}

/** The last fence that starts before a position. */
export const lastFenceBefore = (
  horizon: Horizon,
  position: number,
): Option.Option<Fence> =>
  Arr.get(horizon.fences, countBefore(horizon.starts, position) - 1)

/** Whether the reading has a fence at the offset that nobody closed. */
export const isOpenAt = (horizon: Horizon, offset: number): boolean =>
  Option.exists(fenceAt(horizon, offset), isUnclosed)

/**
 * A longer reading of a part, and, if the fence that it follows is still
 * open in it, its probe: the same span read with the line of each tag that
 * may close a fence blanked from the tag on.
 */
export interface Grown {
  readonly horizon: Horizon
  readonly probe: Option.Option<Horizon>
}

/**
 * Reads ever longer spans from `start`, the first one `from` characters long
 * and each one after it twice as long, until the comment ends, or the fence
 * at `fenceAt` is no longer open in the span, or no longer open in the probe
 * that `probeOf` gives for the span. The probe is read only while the fence
 * is open in the span. A closing line with a tag after it does not close the
 * fence in the span, though the text up to the tag closes it, so without the
 * probe the reading would run on over later parts. The lengths double, so
 * the characters read add up to less than four times the length of the last
 * span.
 */
export const grow = (
  text: string,
  start: number,
  from: number,
  fenceAt: number,
  probeOf: (span: Horizon) => Horizon,
): Grown => {
  const last = String.length(text)
  const doubled = (end: number) => start + growth * (end - start)
  const nextEnd = (end: number) =>
    end >= last ? Option.none() : Option.some(Number.min(doubled(end), last))
  const emit = (end: number) => [end, nextEnd(end)] as const
  const step = (next: Option.Option<number>) => Option.map(next, emit)
  const first = Number.min(start + from, last)
  const ends = Iterable.unfold(Option.some(first), step)
  const withProbe = (span: Horizon): Grown => ({
    horizon: span,
    probe: isOpenAt(span, fenceAt) ? Option.some(probeOf(span)) : Option.none(),
  })
  const grown = Iterable.map(ends, (end) =>
    withProbe(readSpan(text, start, end)),
  )
  const isOpenIn = (reading: Horizon) => isOpenAt(reading, fenceAt)
  const isDone = ({ horizon, probe }: Grown) =>
    horizon.end >= last
    || !isOpenIn(horizon)
    || Option.exists(probe, (each) => !isOpenIn(each))
  const whole = () => withProbe(readSpan(text, start, last))
  return Option.getOrElse(Iterable.findFirst(grown, isDone), whole)
}
