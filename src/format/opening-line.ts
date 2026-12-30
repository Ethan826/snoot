import { Array as Arr, pipe, String } from "effect"
import type { Offset, PageText } from "../domain/fence.ts"

/**
 * The pieces of an opening line: words, and runs of spaces and tabs between
 * them. A double quote starts a quoted part that ends at the next double
 * quote, and spaces and tabs inside it do not split a word. A double quote
 * with no other after it is an ordinary character. Every character of the
 * line falls in exactly one piece, so the pieces add up to the line.
 */
const piecePattern = /(?:"[^"]*"|[^ \t"]|"(?=[^"]*$))+|[ \t]+/g

/** A piece that is a run of spaces and tabs. */
const separatorPattern = /^[ \t]/

/**
 * Splits the text after the backticks or tildes into words, each with its
 * offset in the page. `start` is the offset of the first character of the
 * text. The text is read as the page has it: no Markdown escape or character
 * reference is applied.
 */
export const splitWords = (
  text: string,
  start: Offset,
): ReadonlyArray<PageText> => {
  const pieces = Arr.map(
    Arr.fromIterable(String.matchAll(text, piecePattern)),
    ({ 0: piece }) => piece,
  )
  const offsets = Arr.scan(
    pieces,
    start,
    (offset, piece) => offset + String.length(piece),
  )
  const pieceAt = (piece: string, offset: Offset): PageText => ({
    text: piece,
    offset,
  })
  return pipe(
    Arr.zipWith(pieces, offsets, pieceAt),
    Arr.filter((piece) => !separatorPattern.test(piece.text)),
  )
}
