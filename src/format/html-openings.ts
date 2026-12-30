import { Array as Arr, Option, pipe, String } from "effect"
import type { FailedOpening, PageText } from "../domain/fence.ts"
import type { FenceLine } from "./fence-line.ts"
import { readOpening } from "./fence-line.ts"
import type { MarkdownEvent } from "./markdown-events.ts"
import { entersOneOf, spansOf } from "./markdown-events.ts"

/** The start of a kind of HTML block, and the end that CommonMark needs. */
type Kind = readonly [RegExp, RegExp]

/**
 * The kinds of HTML block that end at a mark of their own, as CommonMark
 * defines them. Any of the four closing tags ends a block of any of the four
 * tags. The start may follow up to three spaces of indentation.
 */
const endedKinds: ReadonlyArray<Kind> = [
  [
    /^[ \t]*<(?:pre|script|style|textarea)(?:[ \t>]|$)/i,
    /<\/(?:pre|script|style|textarea)>/i,
  ],
  [/^[ \t]*<!--/, /-->/],
  [/^[ \t]*<\?/, /\?>/],
  [/^[ \t]*<!\[CDATA\[/, /\]\]>/],
  [/^[ \t]*<![A-Za-z]/, />/],
]

const commentStart = "<!--"
const commentEnd = "-->"

const isData = entersOneOf(["htmlFlowData"])

/**
 * A failed opening for each opening line of a TypeScript fence in an HTML
 * block, except where a reader cannot see the line. Each block is decided
 * from its own text, and never from the page after it.
 *
 * A block of a kind in `endedKinds` hides its lines when its last line has
 * the end of its kind. Without that end, the block runs on to the end of the
 * page, quote or list, and every opening line in it is refused. In a block of
 * any other kind, a line inside a comment is hidden: the last `<!--` before
 * the line has no `-->` after it and before the line, and the block has a
 * `-->` after the line.
 */
export const htmlOpenings = (
  page: string,
  shift: number,
  events: ReadonlyArray<MarkdownEvent>,
): ReadonlyArray<FailedOpening> => {
  const textOf = ([, token]: MarkdownEvent): PageText => ({
    text: String.slice(
      page,
      token.start.offset + shift,
      token.end.offset + shift,
    ),
    offset: token.start.offset + shift,
  })
  const linesIn = (inner: ReadonlyArray<MarkdownEvent>) =>
    Arr.map(Arr.filter(inner, isData), textOf)
  return Arr.flatMap(spansOf(events, ["htmlFlow"]), ({ inner }) =>
    openingsInBlock(linesIn(inner)),
  )
}

/** A block with no line has no opening line. */
const openingsInBlock = (
  lines: ReadonlyArray<PageText>,
): ReadonlyArray<FailedOpening> =>
  Arr.match(lines, {
    onEmpty: () => Arr.empty(),
    onNonEmpty: byKind,
  })

const byKind = (
  lines: Arr.NonEmptyReadonlyArray<PageText>,
): ReadonlyArray<FailedOpening> => {
  const hasEnd = (end: RegExp) => end.test(Arr.lastNonEmpty(lines).text)
  const ended = (end: RegExp) => (hasEnd(end) ? Arr.empty() : openingsOf(lines))
  return Option.match(endOf(Arr.headNonEmpty(lines).text), {
    onNone: () => outsideComments(lines),
    onSome: ended,
  })
}

/** The end of the block's kind, if the first line starts a kind with one. */
const endOf = (first: string): Option.Option<RegExp> => {
  const starts = ([start]: Kind) => start.test(first)
  const endOfKind = ([, end]: Kind) => end
  return pipe(Arr.findFirst(endedKinds, starts), Option.map(endOfKind))
}

/** The opening lines that no comment of the block hides. */
const outsideComments = (
  lines: ReadonlyArray<PageText>,
): ReadonlyArray<FailedOpening> => {
  const openBefore = (isOpen: boolean, line: PageText) =>
    [isOpenAfter(isOpen, line.text), isOpen] as const
  const endAfter = (hasEnd: boolean, line: PageText) =>
    [hasEnd || String.includes(line.text, commentEnd), hasEnd] as const
  const [, isOpen] = Arr.mapAccum(lines, false, openBefore)
  const [, reversedEnds] = Arr.mapAccum(Arr.reverse(lines), false, endAfter)
  const isHidden = Arr.zipWith(isOpen, Arr.reverse(reversedEnds), both)
  const isShown = ([, hidden]: readonly [PageText, boolean]) => !hidden
  const lineOf = ([line]: readonly [PageText, boolean]) => line
  const shown = Arr.filter(Arr.zip(lines, isHidden), isShown)
  return openingsOf(Arr.map(shown, lineOf))
}

const both = (one: boolean, other: boolean): boolean => one && other

/**
 * Whether a comment is open after a line: after the line's last `<!--`, no
 * `-->` comes; or, with no `<!--` in the line, the comment was open and the
 * line has no `-->`.
 */
const isOpenAfter = (wasOpen: boolean, text: string): boolean => {
  const opensFrom = (index: number) =>
    !String.includes(
      String.slice(text, index + String.length(commentStart)),
      commentEnd,
    )
  return Option.match(String.lastIndexOf(text, commentStart), {
    onNone: () => wasOpen && !String.includes(text, commentEnd),
    onSome: opensFrom,
  })
}

const openingsOf = (lines: ReadonlyArray<PageText>) =>
  Arr.getSomes(Arr.map(lines, failedAt))

/** A failed opening at the first mark, if the line opens a TypeScript fence. */
const failedAt = (line: PageText): Option.Option<FailedOpening> => {
  const failed = (opening: FenceLine): FailedOpening => ({
    _tag: "FailedOpening",
    offset: line.offset + String.length(opening.prefix),
  })
  return Option.map(readOpening(line.text), failed)
}
