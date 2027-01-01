import { Array as Arr, Option, pipe, Record, String } from "effect"
import type { FailedOpening } from "../domain/fence.ts"
import { FenceLanguage } from "../domain/fence-language.ts"
import type { MarkdownEvent, MarkdownToken, Span } from "./markdown-events.ts"
import { spansOf, startsLineBreak } from "./markdown-events.ts"

/** The line that a paragraph is in, while reading its events. */
interface Scan {
  readonly isInHtml: boolean
  readonly isWaiting: boolean
  readonly open: Option.Option<number>
}

/** The text of one line of a paragraph, in micromark's offsets. */
interface Line {
  readonly start: number
  readonly end: number
}

/** A scan after one event, and the line that the event ended, if any. */
type Stepped = readonly [Scan, Option.Option<Line>]

/** Text that micromark reads line by line, as a reader sees it. */
const paragraphTypes = ["paragraph", "setextHeadingText"]

/** Tokens before the text of a line: indentation and container markers. */
const prefixTypes = [
  "lineEnding",
  "linePrefix",
  "listItemIndent",
  "blockQuotePrefix",
  "blockQuoteMarker",
  "blockQuotePrefixWhitespace",
]

/**
 * Indentation, then three or more backticks or tildes, then any whitespace.
 * Whitespace is the class `\s` of JavaScript, such as a space, a tab or a
 * nonbreaking space (U+00A0). The line has no line ending.
 */
const markers = "^(\\s*)(?:`{3,}|~{3,})\\s*"

/** What ends the language: whitespace, or the end of the line. */
const after = "(?:\\s|$)"

const languages = Arr.join(Record.values(FenceLanguage.enums), "|")

/**
 * Three or more backticks or tildes, perhaps whitespace, and a language that
 * Snoot selects, then whitespace or the end of the line. The first group is
 * the indentation before the backticks or tildes.
 */
const openingPattern = new RegExp(`${markers}(?:${languages})${after}`)

/**
 * Every line that looks like the start of a TypeScript fence where micromark
 * reads a paragraph or the text of a heading. A line that starts inside
 * inline HTML, such as a comment, is not one: a reader does not see it.
 */
export const failedOpenings = (
  page: string,
  shift: number,
  events: ReadonlyArray<MarkdownEvent>,
): ReadonlyArray<FailedOpening> =>
  Arr.flatMap(spansOf(events, paragraphTypes), (span) =>
    failedIn(page, shift, span),
  )

const failedIn = (page: string, shift: number, span: Span) => {
  const failedOn = (line: Line) => failedAt(page, shift, line)
  return Arr.getSomes(Arr.map(linesOf(span), failedOn))
}

/**
 * The lines of a paragraph, in one pass over its events. A line starts at
 * the start of the span, or at the first token after a line ending that is
 * not indentation or a container marker, and ends at the next line ending
 * or at the end of the span. A line ending inside inline HTML ends a line
 * and starts none.
 */
const linesOf = (span: Span): ReadonlyArray<Line> => {
  const first: Scan = {
    isInHtml: false,
    isWaiting: false,
    open: Option.some(span.token.start.offset),
  }
  const [last, ended] = Arr.mapAccum(span.inner, first, step)
  const toEnd = (start: number): Line => ({ start, end: span.token.end.offset })
  const unended = Option.toArray(Option.map(last.open, toEnd))
  return Arr.appendAll(Arr.getSomes(ended), unended)
}

const step = (scan: Scan, event: MarkdownEvent): Stepped => {
  const [kind, token] = event
  return kind === "exit"
    ? [leave(scan, token), Option.none()]
    : enter(record(scan, token), event)
}

const leave = (scan: Scan, token: MarkdownToken): Scan =>
  token.type === "htmlText" ? { ...scan, isInHtml: false } : scan

/** A line ending ends the open line, and outside HTML waits for the next. */
const enter = (scan: Scan, event: MarkdownEvent): Stepped => {
  const isBreak = startsLineBreak(event)
  const end = event[1].start.offset
  const next: Scan = {
    isInHtml: scan.isInHtml || event[1].type === "htmlText",
    isWaiting: isBreak ? !scan.isInHtml : scan.isWaiting,
    open: isBreak ? Option.none() : scan.open,
  }
  const ended = Option.filter(scan.open, () => isBreak)
  return [next, Option.map(ended, (start) => ({ start, end }))]
}

/** Opens a line at the first token of its text. */
const record = (scan: Scan, token: MarkdownToken): Scan => {
  const isFirst = scan.isWaiting && !Arr.contains(prefixTypes, token.type)
  const open = Option.some(token.start.offset)
  return isFirst ? { ...scan, isWaiting: false, open } : scan
}

const failedAt = (
  page: string,
  shift: number,
  { start, end }: Line,
): Option.Option<FailedOpening> => {
  const text = String.slice(page, start + shift, end + shift)
  return pipe(
    String.match(text, openingPattern),
    Option.flatMap((found) => Arr.get(found, 1)),
    Option.map((indentation): FailedOpening => ({
      _tag: "FailedOpening",
      offset: start + shift + String.length(indentation),
    })),
  )
}
