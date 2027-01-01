import { Array as Arr, Iterable, Option, pipe, String } from "effect"
import type { Offset } from "../domain/fence.ts"
import { countBefore } from "./sorted-positions.ts"

/** One line of the Markdown of a comment. */
export interface CommentLine {
  /** Where the line starts in the Markdown. */
  readonly start: number
  /** Where its line ending starts in the Markdown, or where the text ends. */
  readonly end: number
  /** What to add to a position in the line to give its place in the file. */
  readonly shift: number
}

/** The Markdown of a comment, and where each of its lines is in the file. */
export interface CommentText {
  readonly text: string
  readonly lines: Arr.NonEmptyReadonlyArray<CommentLine>
  /** The start of each line, in order, for searches. */
  readonly starts: ReadonlyArray<number>
  /** The start of each line in the file, in order, for searches. */
  readonly fileStarts: ReadonlyArray<number>
}

/**
 * A line of the body of a comment. It runs from `from` to its line ending at
 * `to`, and the next line starts at `next`. The last line has no line
 * ending, so its `to` and `next` are the end of the body.
 */
interface BodyLine {
  readonly from: number
  readonly to: number
  readonly next: number
}

/** The Markdown of one line and its line ending, from `from` in the body. */
interface Piece {
  readonly line: BodyLine
  readonly from: number
  readonly text: string
}

/** Where a line starts, where its ending starts, and where the next starts. */
type LineParts = readonly [readonly [number, number], number]

/** Where a line ending starts, and where the line after it starts. */
type Ending = readonly [number, number]

const opener = "/**"
const closer = "*/"
const slash = "/"
const space = " "
const loneCarriageReturn = "\r"
const lineFeed = "\n"

/** Where the body starts in the text of a comment: after `/**`. */
export const bodyStart = String.length(opener)

/**
 * The length of the shortest whole comment, in which the opening and the
 * closing marks share no character.
 */
const shortest = String.length(opener) + String.length(closer)

/** A line ending: CRLF, a lone CR, or LF. */
const lineEnding = /\r\n|\r|\n/g

/**
 * Whitespace, one star, and one space, at the start of a later line. The
 * whitespace is any character of `\s` of JavaScript, which TSDoc's
 * LineExtractor skips. A later line holds no LF or CR, so `\s` cannot cross
 * a line ending.
 */
const starPrefix = /^\s*\* ?/

/**
 * The text between `/**` and `*\/`, if the text is one whole documentation
 * comment: it starts with `/**`, ends with `*\/`, and has no other `*\/`.
 * TypeScript ends a comment at its first `*\/`, so `/**\/` is not one, and
 * neither is `/**\/ x *\/`.
 */
export const commentBody = (text: string): Option.Option<string> => {
  const end = String.length(text) - String.length(closer)
  const body = String.slice(text, String.length(opener), end)
  const isWhole =
    String.length(text) >= shortest
    && String.startsWith(text, opener)
    && String.endsWith(text, closer)
    && !String.startsWith(body, slash)
    && !String.includes(body, closer)
  return Option.liftPredicate(body, () => isWhole)
}

/**
 * The Markdown of a comment body, as TSDoc reads it, and where each line is
 * in the file. `bodyOffset` is the position of the body in the file.
 *
 * The first line loses one space at its start. Each later line loses the
 * whitespace at its start, one star, and one space after the star. The
 * whitespace is any character of `\s` of JavaScript, as in TSDoc, such as a
 * nonbreaking space, U+2028 or U+2029, which do not end a line here. A later
 * line without a star after its whitespace keeps every character, so in a
 * comment without stars the star of a list item is lost, as in TSDoc.
 *
 * A lone CR becomes LF, and the other line endings stay as they are. When a
 * blank line loses its star, its line ending follows the one before it, and
 * a lone CR followed by LF would join into one CRLF, so that the two lines
 * became one. LF has the length of a lone CR, so no offset moves.
 */
export const commentText = (body: string, bodyOffset: Offset): CommentText => {
  const pieceOf = (line: BodyLine, index: number): Piece => {
    const from = keptFrom(body, line, index)
    const ending = lineFeedFor(String.slice(body, line.to, line.next))
    return { line, from, text: `${String.slice(body, from, line.to)}${ending}` }
  }
  const pieces = Arr.map(bodyLines(body), pieceOf)
  const after = (at: number, piece: Piece) => at + String.length(piece.text)
  const starts = Arr.scan(pieces, 0, after)
  const toLine = ([{ line, from }, start]: readonly [Piece, number]) => ({
    start,
    end: start + line.to - from,
    shift: bodyOffset + from - start,
  })
  const lines = Arr.map(Arr.zip(pieces, starts), toLine)
  return {
    text: String.ReducerConcat.combineAll(Arr.map(pieces, textOf)),
    lines,
    starts: Arr.map(lines, (line) => line.start),
    fileStarts: Arr.map(lines, (line) => line.start + line.shift),
  }
}

/** The position in the file of a position in the Markdown of the comment. */
export const fileOffset = (comment: CommentText, position: number): Offset =>
  position + lineOf(comment, position).shift

/**
 * The position in the Markdown of a position in the file, which must be in
 * the Markdown of its line, and not in the star or the whitespace before it.
 */
export const markdownOffset = (
  comment: CommentText,
  position: Offset,
): number => {
  const index = countBefore(comment.fileStarts, position + 1) - 1
  const line = Option.getOrElse(Arr.get(comment.lines, index), () =>
    Arr.headNonEmpty(comment.lines),
  )
  return position - line.shift
}

/** The start of the line after the one that holds a position, or the end. */
export const nextLineStart = (comment: CommentText, position: number) => {
  const index = countBefore(comment.starts, position + 1)
  return Option.getOrElse(Arr.get(comment.starts, index), () =>
    String.length(comment.text),
  )
}

/**
 * The line of the Markdown that holds a position. A line holds its line
 * ending, and the last line holds the end of the text.
 */
export const lineOf = (comment: CommentText, position: number): CommentLine =>
  pipe(
    Arr.get(comment.lines, countBefore(comment.starts, position + 1) - 1),
    Option.getOrElse(() => Arr.headNonEmpty(comment.lines)),
  )

const textOf = (piece: Piece): string => piece.text

/** A lone CR as LF, and any other line ending, or none, as it is. */
const lineFeedFor = (ending: string): string =>
  ending === loneCarriageReturn ? lineFeed : ending

/** The lines of the body, split at each line ending. */
const bodyLines = (body: string): Arr.NonEmptyReadonlyArray<BodyLine> => {
  const found = Iterable.map(String.matchAll(body, lineEnding), endingOf)
  const endings = Arr.fromIterable(Iterable.getSomes(found))
  const end = String.length(body)
  const froms = Arr.prepend(Arr.map(endings, nextStart), 0)
  const tos = Arr.append(Arr.map(endings, endingStart), end)
  const nexts = Arr.append(Arr.map(endings, nextStart), end)
  const lineOfParts = ([[from, to], next]: LineParts): BodyLine => ({
    from,
    to,
    next,
  })
  return Arr.map(Arr.zip(Arr.zip(froms, tos), nexts), lineOfParts)
}

const endingStart = ([at]: Ending): number => at

const nextStart = ([, after]: Ending): number => after

const endingOf = (found: RegExpMatchArray): Option.Option<Ending> => {
  const [text] = found
  const span = (at: number): Ending => [at, at + String.length(text)]
  return Option.map(Option.fromUndefinedOr(found.index), span)
}

/** Where the Markdown of a line starts in the body. */
const keptFrom = (body: string, line: BodyLine, index: number): number => {
  const text = String.slice(body, line.from, line.to)
  const removed =
    index === 0 ? firstLineStart(text) : String.length(laterLineStart(text))
  return line.from + removed
}

/** The first line loses one space, if it starts with one. */
const firstLineStart = (text: string): number =>
  String.startsWith(text, space) ? 1 : 0

/** A later line loses its whitespace, a star, and one space. */
const laterLineStart = (text: string): string =>
  pipe(
    String.match(text, starPrefix),
    Option.map(([found]) => found),
    Option.getOrElse(() => String.empty),
  )
