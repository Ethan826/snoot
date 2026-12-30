import { Array as Arr, HashMap, Number, Option, pipe, String } from "effect"
import type { ContentLine, Offset } from "../domain/fence.ts"
import type { FenceLine } from "./fence-line.ts"
import {
  compactPrefix,
  prefixWithoutLists,
  readClosing,
  readOpening,
} from "./fence-line.ts"

/**
 * The closing lines after a content line. The key is the character of the
 * marks and the compact prefix; the value is the most marks of that key.
 */
type LaterClosings = HashMap.HashMap<string, number>

/** A step from the last content line back: the closings, and a hidden line. */
type Stepped = readonly [LaterClosings, Option.Option<Offset>]

const backtick = "`"

/**
 * The offsets of the hidden opening lines of a closed fence, in the order of
 * the page. `outer` is the backticks or tildes that open the fence.
 *
 * A content line is a hidden opening line if it opens a TypeScript fence with
 * the character of `outer`, at least as many times; if, for backticks, no
 * other backtick follows the marks; and if no later content line closes it.
 * A later line closes it if it has only that character after its prefix, at
 * least as many times, and perhaps spaces or tabs, and if its prefix matches.
 * Two prefixes match when they are the same without spaces and tabs, or when
 * the closing prefix is the opening prefix without its list markers, as for
 * a fence in a list item.
 *
 * One pass from the last line back keeps the closings seen so far, so the
 * work grows with the number of lines.
 */
export const hiddenOpenings = (
  outer: string,
  lines: ReadonlyArray<ContentLine>,
): ReadonlyArray<Offset> => {
  const step = (later: LaterClosings, line: ContentLine): Stepped => [
    withClosing(later, line),
    hiddenAt(outer, later, line),
  ]
  const start: LaterClosings = HashMap.empty()
  const [, found] = Arr.mapAccum(Arr.reverse(lines), start, step)
  return Arr.reverse(Arr.getSomes(found))
}

const keyOf = (marks: string, prefix: string): string =>
  String.ReducerConcat.combineAll([String.slice(marks, 0, 1), prefix])

/** The closings after the line, with the line itself if it is a closing. */
const withClosing = (later: LaterClosings, line: ContentLine) => {
  const add = (closing: FenceLine) => {
    const key = keyOf(closing.marks, compactPrefix(closing))
    const count = String.length(closing.marks)
    const atLeast = (seen: number) => Number.max(seen, count)
    const most = Option.match(HashMap.get(later, key), {
      onNone: () => count,
      onSome: atLeast,
    })
    return HashMap.set(later, key, most)
  }
  return Option.match(readClosing(line.text), {
    onNone: () => later,
    onSome: add,
  })
}

/** The offset of the first mark, if the line is a hidden opening line. */
const hiddenAt = (
  outer: string,
  later: LaterClosings,
  line: ContentLine,
): Option.Option<Offset> => {
  const isHidden = (opening: FenceLine) =>
    fitsOuter(outer, opening) && !isClosedLater(later, opening)
  const offsetOf = (opening: FenceLine) =>
    line.offset + String.length(opening.prefix)
  return pipe(
    readOpening(line.text),
    Option.filter(isHidden),
    Option.map(offsetOf),
  )
}

/**
 * The same character as the outer fence, at least as many times, and no
 * backtick after backtick marks, since such a line opens no fence.
 */
const fitsOuter = (outer: string, opening: FenceLine): boolean => {
  const character = String.slice(opening.marks, 0, 1)
  const isBacktick = character === backtick
  return (
    character === String.slice(outer, 0, 1)
    && String.length(opening.marks) >= String.length(outer)
    && !(isBacktick && String.includes(opening.rest, backtick))
  )
}

const isClosedLater = (later: LaterClosings, opening: FenceLine): boolean => {
  const needed = String.length(opening.marks)
  const prefixes = [compactPrefix(opening), prefixWithoutLists(opening)]
  const isEnough = (count: number) => count >= needed
  const closes = (prefix: string) =>
    Option.exists(HashMap.get(later, keyOf(opening.marks, prefix)), isEnough)
  return Arr.some(prefixes, closes)
}
