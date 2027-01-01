import { Array as Arr, Iterable, Option, pipe, String } from "effect"

/** The part of a sorted list that a search has not yet ruled out. */
type Bounds = readonly [low: number, high: number]

/** The bounds after one step of a search, twice, or none when it ends. */
type Step = Option.Option<readonly [Bounds, Bounds]>

/** Each step of a search halves the bounds. */
const halving = 2

/**
 * How many positions of a sorted list are less than `position`. A binary
 * search, so each call takes a number of steps that grows with the logarithm
 * of the length of the list.
 */
export const countBefore = (
  sorted: ReadonlyArray<number>,
  position: number,
): number => {
  const isBefore = (index: number) =>
    Option.exists(Arr.get(sorted, index), (each) => each < position)
  const narrow = ([low, high]: Bounds): Step => {
    const middle = Math.floor((low + high) / halving)
    const next: Bounds = isBefore(middle) ? [middle + 1, high] : [low, middle]
    return low < high ? Option.some([next, next]) : Option.none()
  }
  const start: Bounds = [0, Arr.length(sorted)]
  const steps = Arr.unfold(start, narrow)
  const [low] = Option.getOrElse(Arr.last(steps), () => start)
  return low
}

/** Whether a sorted list holds the position. */
export const hasPosition = (
  sorted: ReadonlyArray<number>,
  position: number,
): boolean => countBefore(sorted, position + 1) > countBefore(sorted, position)

/**
 * Ranges of a text, each from its start up to its end, in order, with none
 * overlapping another.
 */
export interface Ranges {
  readonly starts: ReadonlyArray<number>
  readonly ends: ReadonlyArray<number>
}

/** Whether a position is in one of the ranges. */
export const isInRanges = (ranges: Ranges, position: number): boolean => {
  const index = countBefore(ranges.starts, position + 1) - 1
  return Option.exists(Arr.get(ranges.ends, index), (end) => position < end)
}

/** The start of every match of a global pattern, in the order of the text. */
export const positionsOf = (
  text: string,
  pattern: RegExp,
): ReadonlyArray<number> => {
  const indexOf = (found: RegExpMatchArray) =>
    Option.fromUndefinedOr(found.index)
  return pipe(
    String.matchAll(text, pattern),
    Iterable.map(indexOf),
    Iterable.getSomes,
    Arr.fromIterable,
  )
}
