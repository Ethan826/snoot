import { Array as Arr, Iterable, Option, String } from "effect"
import type {
  Closed,
  ContentLine,
  Fence,
  PageText,
  Unclosed,
} from "../domain/fence.ts"
import type { MarkdownEvent, MarkdownToken, Span } from "./markdown-events.ts"
import { entersOneOf } from "./markdown-events.ts"
import { hiddenOpenings } from "./hidden-openings.ts"
import { splitWords } from "./opening-line.ts"

/** An event, and how many line endings of the fence start at or before it. */
interface Counted {
  readonly event: MarkdownEvent
  readonly count: number
}

const isWordPart = entersOneOf(["codeFencedFenceInfo", "codeFencedFenceMeta"])
const isLineEnding = entersOneOf(["lineEnding"])
const isFenceLine = entersOneOf(["codeFencedFence"])
const isValue = entersOneOf(["codeFlowValue"])
const isSequence = entersOneOf(["codeFencedFenceSequence"])
const isEnter = ([kind]: MarkdownEvent): boolean => kind === "enter"

/**
 * Reads the fence that micromark found as one `codeFenced` token. `shift`
 * is added to each offset of micromark to give the offset in the page.
 */
export const fenceOf = (page: string, shift: number, span: Span): Fence => ({
  _tag: "Fence",
  offset: span.token.start.offset + shift,
  words: wordsOf(page, shift, span),
  closing: closingOf(page, shift, span),
})

/** The text from micromark's first word to its last, split into words. */
const wordsOf = (
  page: string,
  shift: number,
  span: Span,
): ReadonlyArray<PageText> => {
  const textOf = (parts: Arr.NonEmptyReadonlyArray<MarkdownEvent>) => {
    const start = Arr.headNonEmpty(parts)[1].start.offset + shift
    const end = Arr.lastNonEmpty(parts)[1].end.offset + shift
    return splitWords(String.slice(page, start, end), start)
  }
  return Arr.match(Arr.filter(span.inner, isWordPart), {
    onEmpty: () => Arr.empty(),
    onNonEmpty: textOf,
  })
}

/**
 * A fence is closed when it has a closing line as well as its opening line.
 * Only a closed fence has content lines and hidden opening lines.
 */
const closingOf = (
  page: string,
  shift: number,
  span: Span,
): Closed | Unclosed =>
  Arr.length(Arr.filter(span.inner, isFenceLine)) > 1
    ? closedOf(page, shift, span)
    : { _tag: "Unclosed" }

/**
 * A closed fence, with its content lines and its hidden opening lines.
 * micromark starts every fence with the sequence of its marks, so the
 * sequence is always there, and a fence without one would have no marks
 * for a content line to share.
 */
const closedOf = (page: string, shift: number, span: Span): Closed => {
  const lines = linesOf(page, shift, span)
  const hiddenIn = (outer: string) => hiddenOpenings(outer, lines)
  const textOf = ([, token]: MarkdownEvent) =>
    String.slice(page, token.start.offset + shift, token.end.offset + shift)
  const outer = Option.map(Arr.findFirst(span.inner, isSequence), textOf)
  return {
    _tag: "Closed",
    lines,
    hiddenOpenings: Option.match(outer, {
      onNone: () => Arr.empty(),
      onSome: hiddenIn,
    }),
  }
}

/**
 * The content lines of a closed fence: one for each part between two line
 * endings inside the fence. The part after the last line ending is the
 * closing line, which has no next line ending, so pairing each part with the
 * start of the next one leaves it out. A part with no value is a blank line.
 */
const linesOf = (
  page: string,
  shift: number,
  span: Span,
): ReadonlyArray<ContentLine> => {
  const groups = segmentEvents(span.inner)
  const ends = Arr.drop(Arr.map(groups, startOf), 1)
  return Arr.zipWith(groups, ends, (group, end) =>
    lineIn(page, shift, end, Arr.filter(Arr.tailNonEmpty(group), isEnter)),
  )
}

/**
 * The events of each part, in one pass: each group starts with the line
 * ending that starts the part and holds every event up to the next one. A
 * token that starts and ends where the next line ending starts belongs to
 * the part before it, such as the empty value of a line that is one tab.
 * `Iterable.groupWith` builds the groups without copying the rest of the
 * events for each one, as `Array.groupWith` does.
 */
const segmentEvents = (
  events: ReadonlyArray<MarkdownEvent>,
): ReadonlyArray<Arr.NonEmptyReadonlyArray<MarkdownEvent>> => {
  const count = (seen: number, event: MarkdownEvent) => {
    const next = isLineEnding(event) ? seen + 1 : seen
    return [next, { event, count: next }] as const
  }
  const [, counted] = Arr.mapAccum(events, 0, count)
  const after = Arr.filter(counted, isAfterLineEnding)
  const groups = Iterable.groupWith(after, sameCount)
  return Arr.map(Arr.fromIterable(groups), eventsOf)
}

const isAfterLineEnding = ({ count }: Counted): boolean => count > 0

const sameCount = (one: Counted, other: Counted): boolean =>
  one.count === other.count

const eventsOf = (
  group: Arr.NonEmptyReadonlyArray<Counted>,
): Arr.NonEmptyReadonlyArray<MarkdownEvent> =>
  Arr.map(group, ({ event }) => event)

/** Where the line ending that starts a part starts. */
const startOf = (group: Arr.NonEmptyReadonlyArray<MarkdownEvent>): number =>
  Arr.headNonEmpty(group)[1].start.offset

/**
 * The line of one part. A blank line has an empty text, at the offset of the
 * line ending that ends it.
 */
const lineIn = (
  page: string,
  shift: number,
  end: number,
  parts: ReadonlyArray<MarkdownEvent>,
): ContentLine =>
  Option.match(Arr.findFirst(parts, isValue), {
    onNone: () => ({ text: String.empty, offset: end + shift, spaces: 0 }),
    onSome: (event) => lineOf(page, shift, event),
  })

/**
 * A line with a value. micromark serializes the spaces that a tab leaves
 * before the value, which are not characters of the page, so the difference
 * in length counts them.
 */
const lineOf = (
  page: string,
  shift: number,
  [, token, context]: MarkdownEvent,
): ContentLine => {
  const offset = token.start.offset + shift
  return {
    text: String.slice(page, offset, token.end.offset + shift),
    offset,
    spaces: tabSpaces(token, context.sliceSerialize(token)),
  }
}

const tabSpaces = (token: MarkdownToken, serialized: string): number =>
  String.length(serialized) - (token.end.offset - token.start.offset)
