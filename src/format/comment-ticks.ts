import { Array as Arr, Iterable, Option, pipe, String } from "effect"
import { isPrefix } from "./fence-line.ts"
import { countBefore } from "./sorted-positions.ts"

/** Where a line of the Markdown starts, and where its line ending starts. */
interface LineSpan {
  readonly start: number
  readonly end: number
}

/**
 * The text of a line before its first backtick, if three backticks start
 * there. The pattern repeats no group. At each line start it scans the line
 * up to its first backtick once, and at any other position the lookbehind
 * fails at once, so the whole search grows with the length of the text.
 */
const beforeTicks = /(?<=^|[\r\n])[^`\r\n]*(?=```)/g

/** The least number of backticks of the run before a tag that they hide. */
const tickRun = 3

/**
 * The first backtick of each line whose text before it is a prefix, and that
 * starts three or more backticks there. Each line gives at most one match, so
 * the prefixes checked add up to at most the length of the text.
 */
export const tickRunsOf = (text: string): ReadonlyArray<number> => {
  const runOf = (found: RegExpMatchArray) =>
    pipe(
      Option.all({
        lineStart: Option.fromUndefinedOr(found.index),
        prefix: Arr.head(found),
      }),
      Option.filter(({ prefix }) => isPrefix(prefix)),
      Option.map(({ lineStart, prefix }) => lineStart + String.length(prefix)),
    )
  return pipe(
    String.matchAll(text, beforeTicks),
    Iterable.map(runOf),
    Iterable.getSomes,
    Arr.fromIterable,
  )
}

/**
 * Whether the text of the line before the tag at `at` is a prefix, three or
 * more backticks, and then text with no backtick, and a backtick follows the
 * tag on its line. The backticks before the tag must all be in one run, which
 * starts at a position of `tickRuns`. This looks at the line alone, wherever
 * it is: in a fence, after four spaces, or in HTML. Each step is a binary
 * search of a sorted list of positions.
 */
export const followsTicks = (
  backticks: ReadonlyArray<number>,
  tickRuns: ReadonlyArray<number>,
  at: number,
  line: LineSpan,
): boolean => {
  const low = countBefore(backticks, line.start)
  const high = countBefore(backticks, at)
  const count = high - low
  const isRunStart = (first: number) =>
    countBefore(tickRuns, first + 1) > countBefore(tickRuns, first)
  const isOneRun = Option.exists(
    Option.all([Arr.get(backticks, low), Arr.get(backticks, high - 1)]),
    ([first, last]) =>
      count >= tickRun && count === last - first + 1 && isRunStart(first),
  )
  const after = countBefore(backticks, line.end) - high
  return isOneRun && after > 0
}
