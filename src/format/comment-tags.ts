import { Array as Arr, Iterable, Number, Option, pipe, String } from "effect"
import type { CommentText } from "./comment-text.ts"
import { lineOf } from "./comment-text.ts"
import { followsTicks, tickRunsOf } from "./comment-ticks.ts"
import { readClosing } from "./fence-line.ts"
import { countBefore, positionsOf } from "./sorted-positions.ts"

/**
 * A block tag of TSDoc in the Markdown of a comment, with what the reading
 * of the comment needs to know about the text around it. Whether it counts
 * as a tag also depends on the part of the comment that it is in.
 */
export interface Tag {
  /** The position of its `@`. */
  readonly start: number
  /** The position right after its name. */
  readonly end: number
  readonly isExample: boolean
  /** Where its line starts and where the line ending of that line starts. */
  readonly lineStart: number
  readonly lineEnd: number
  /** Where the line before it starts, or its own line if it has none. */
  readonly previousLineStart: number
  /** An odd number of backticks before it on its line, and one after it. */
  readonly isInInlineCode: boolean
  /**
   * Whether the text of its line before it is a prefix, three or more
   * backticks, and text with no backtick, and a backtick follows it on its
   * line. See `followsTicks` in `comment-ticks.ts`.
   */
  readonly followsTicks: boolean
  /** The last `<!--` before it, if no `-->` comes between them. */
  readonly openComment: Option.Option<number>
  /** Whether a `-->` comes after it in the comment. */
  readonly hasCommentEnd: boolean
  /**
   * Whether the text of its line before it has the form of a closing line:
   * a prefix, backticks or tildes, and spaces or tabs. Only then can the
   * fence around the tag close before it.
   */
  readonly followsClosing: boolean
}

/** The positions of the marks that decide whether a tag counts. */
interface Marks {
  readonly backticks: ReadonlyArray<number>
  readonly tildes: ReadonlyArray<number>
  /** Each `@` right after a backtick or a tilde and spaces or tabs. */
  readonly afterMarks: ReadonlyArray<number>
  /**
   * The first backtick of each line that has a prefix and then three or more
   * backticks.
   */
  readonly tickRuns: ReadonlyArray<number>
  readonly opens: ReadonlyArray<number>
  readonly closes: ReadonlyArray<number>
}

/** The marks of one kind in a range of the text. */
interface MarksIn {
  readonly count: number
  readonly first: Option.Option<number>
  readonly last: Option.Option<number>
}

/**
 * A block tag of TSDoc, in upper or lower case: at the start of a line or
 * after a space or a tab, and before a space, a tab, or the end of a line. A
 * block tag that a project defines in `tsdoc.json` is not one of them.
 */
const blockTag =
  /(?<=^|[ \t\r\n])@(?:decorator|defaultValue|deprecated|example|param|privateRemarks|remarks|returns|see|throws|typeParam)(?=[ \t\r\n]|$)/gi

/**
 * An `@` after a backtick or a tilde and then spaces or tabs. The pattern
 * matches the `@` first, so the lookbehind runs only at an `@`, and scans
 * the spaces and tabs before it once. Those runs do not overlap, so the
 * whole search grows with the length of the text.
 */
const atAfterMarks = /@(?<=[`~][ \t]+@)/g

const exampleName = "example"
const commentOpen = "<!--"
const commentClose = "-->"
const pairs = 2

/** Every block tag of the Markdown, in order. */
export const findTags = (comment: CommentText): ReadonlyArray<Tag> => {
  const marks: Marks = {
    backticks: positionsOf(comment.text, /`/g),
    tildes: positionsOf(comment.text, /~/g),
    afterMarks: positionsOf(comment.text, atAfterMarks),
    tickRuns: tickRunsOf(comment.text),
    opens: positionsOf(comment.text, /<!--/g),
    closes: positionsOf(comment.text, /-->/g),
  }
  const tagOf = (found: RegExpMatchArray) =>
    Option.map(Option.fromUndefinedOr(found.index), (at) =>
      describeTag(comment, marks, at, found),
    )
  return pipe(
    String.matchAll(comment.text, blockTag),
    Iterable.map(tagOf),
    Iterable.getSomes,
    Arr.fromIterable,
  )
}

const describeTag = (
  comment: CommentText,
  marks: Marks,
  at: number,
  [whole]: RegExpMatchArray,
): Tag => {
  const line = lineOf(comment, at)
  const previous = lineOf(comment, Number.max(line.start - 1, 0))
  const name = String.toLowerCase(String.slice(whole, 1))
  return {
    start: at,
    end: at + String.length(whole),
    isExample: name === exampleName,
    lineStart: line.start,
    lineEnd: line.end,
    previousLineStart: previous.start,
    isInInlineCode: isInInlineCode(marks.backticks, at, line),
    followsTicks: followsTicks(marks.backticks, marks.tickRuns, at, line),
    openComment: openComment(marks, at),
    hasCommentEnd: countBefore(marks.closes, at) < Arr.length(marks.closes),
    followsClosing: followsClosing(comment.text, marks, at, line.start),
  }
}

/**
 * Whether the text from the start of the line up to the tag is a closing
 * line. The tag must come right after marks and spaces or tabs, and every
 * mark of the line before it must be in that one run, since a closing line
 * has no other. At most one tag of a line passes both tests: a later tag has
 * the earlier tag's `@` between the run and itself. So the text of a line is
 * given to `readClosing` at most once, however many tags the line has.
 */
const followsClosing = (
  text: string,
  marks: Marks,
  at: number,
  lineStart: number,
): boolean => {
  const isAfterMarks =
    countBefore(marks.afterMarks, at + 1) > countBefore(marks.afterMarks, at)
  const isOneRun = () => {
    const ticks = marksIn(marks.backticks, lineStart, at)
    const tildes = marksIn(marks.tildes, lineStart, at)
    const first = Arr.reduce(
      Arr.getSomes([ticks.first, tildes.first]),
      at,
      Number.min,
    )
    const last = Arr.reduce(
      Arr.getSomes([ticks.last, tildes.last]),
      lineStart,
      Number.max,
    )
    return ticks.count + tildes.count === last - first + 1
  }
  const isClosing = () =>
    Option.isSome(readClosing(String.slice(text, lineStart, at)))
  return isAfterMarks && isOneRun() && isClosing()
}

/** How many of the sorted positions are in a range, and the first and last. */
const marksIn = (
  sorted: ReadonlyArray<number>,
  from: number,
  to: number,
): MarksIn => {
  const low = countBefore(sorted, from)
  const high = countBefore(sorted, to)
  const isInRange = () => high > low
  return {
    count: high - low,
    first: Option.filter(Arr.get(sorted, low), isInRange),
    last: Option.filter(Arr.get(sorted, high - 1), isInRange),
  }
}

/** An odd number of backticks before the tag on its line, and one after. */
const isInInlineCode = (
  backticks: ReadonlyArray<number>,
  at: number,
  line: { readonly start: number; readonly end: number },
): boolean => {
  const before = countBefore(backticks, at) - countBefore(backticks, line.start)
  const after = countBefore(backticks, line.end) - countBefore(backticks, at)
  return before % pairs === 1 && after > 0
}

/** The last `<!--` that ends before the tag, if no `-->` follows it there. */
const openComment = (marks: Marks, at: number): Option.Option<number> => {
  const lastOpenStart = at - String.length(commentOpen)
  const lastCloseStart = at - String.length(commentClose)
  const opensBefore = countBefore(marks.opens, lastOpenStart + 1)
  const closesBefore = countBefore(marks.closes, lastCloseStart + 1)
  const isOpen = (open: number) => {
    const afterOpen = open + String.length(commentOpen)
    return closesBefore === countBefore(marks.closes, afterOpen)
  }
  return Option.filter(Arr.get(marks.opens, opensBefore - 1), isOpen)
}
