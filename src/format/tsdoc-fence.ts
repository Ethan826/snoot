import { Array as Arr, Match, Number, Option, pipe, String } from "effect"
import type { Closed, Fence, FenceReading, Unclosed } from "../domain/fence.ts"
import { readFences } from "./markdown-fences.ts"
import { moveFence } from "./move-reading.ts"

/**
 * A fence that TSDoc finds, with positions in the Markdown of the comment:
 * its opening marks, the end of its closing marks, the start of the line of
 * the closing marks, and the start of the line after it.
 */
export interface TsdocSpan {
  readonly opening: number
  readonly end: number
  readonly closingLine: number
  readonly after: number
}

const backtick = "`"

/** TSDoc opens a fence with three backticks, and no more. */
const tsdocMarks = 3

/** A run of backticks. */
const backticks = /`+/g

/**
 * Reads a fence that TSDoc finds, as a closed fence with the words of its
 * opening line and the lines between its marks.
 *
 * The text from after the three opening backticks up to the line of the
 * closing marks goes to `readFences` alone, between marks that are longer
 * than every run of backticks in it, so that micromark gives the words and
 * the lines and finds the closing marks at the end. The lines keep the
 * spaces at their ends, which TSDoc removes. TSDoc refuses a backtick after
 * the opening marks, so none is there.
 *
 * The fence has no hidden opening lines here: no line can have as many
 * backticks as the new marks. If micromark did not read the text as one
 * closed fence from the new marks, which TSDoc's rules for the opening line
 * and those marks rule out, the fence would be unclosed, so that Snoot
 * refuses it and does not lose it.
 */
export const readTsdocFence = (text: string, span: TsdocSpan): Fence => {
  const inner = String.slice(text, span.opening + tsdocMarks, span.closingLine)
  const marks = String.repeat(backtick, longestRun(inner) + 1)
  const page = String.ReducerConcat.combineAll([marks, inner, marks])
  const shift = span.opening + tsdocMarks - String.length(marks)
  const inText = (position: number) => position + shift
  const moved = (fence: Fence) => moveFence(fence, inText)
  const found = pipe(
    readFences(page),
    Arr.findFirst(isFenceAtStart),
    Option.map(moved),
  )
  return Option.match(found, {
    onNone: () => unclosedAt(span.opening),
    onSome: (fence) => withOffset(fence, span.opening),
  })
}

/** The most backticks in one run of the text, and never fewer than two. */
const longestRun = (inner: string): number =>
  pipe(
    Arr.fromIterable(String.matchAll(inner, backticks)),
    Arr.map(lengthOfRun),
    Arr.reduce(tsdocMarks - 1, Number.max),
  )

const lengthOfRun = ([run]: RegExpMatchArray): number => String.length(run)

/**
 * Whether the reading is a fence at the start of the page, where the new
 * marks are. A fence that micromark opens later in the text is not the fence
 * of TSDoc, so its words and its lines are not those of that fence.
 */
const isFenceAtStart = (reading: FenceReading): reading is Fence =>
  Match.valueTags(reading, {
    Fence: ({ offset }) => offset === 0,
    FailedOpening: () => false,
  })

const unclosedAt = (offset: number): Fence => ({
  _tag: "Fence",
  offset,
  words: Arr.empty(),
  closing: { _tag: "Unclosed" },
})

/** The fence at the offset of TSDoc's marks, with no hidden opening line. */
const withOffset = (fence: Fence, offset: number): Fence => {
  const closing = Match.valueTags(fence.closing, {
    Closed: ({ lines }): Closed | Unclosed => ({
      _tag: "Closed",
      lines,
      hiddenOpenings: Arr.empty(),
    }),
    Unclosed: (unclosed): Closed | Unclosed => unclosed,
  })
  return { ...fence, offset, closing }
}
