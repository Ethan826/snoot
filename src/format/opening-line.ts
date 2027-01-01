import { Array as Arr, Iterable, Option, pipe, String } from "effect"
import type { Offset, PageText } from "../domain/fence.ts"

/** A run of whitespace between two words, from `start` up to `end`. */
interface Blanks {
  readonly start: number
  readonly end: number
}

const quote = '"'

/**
 * A quoted part, from a double quote to the next one, or a run of whitespace:
 * the class `\s` of JavaScript, which has the space, the tab, and other
 * characters such as the nonbreaking space (U+00A0). The text is one line, so
 * it has no line ending. Read from the start of the text, a run that this
 * finds lies outside every quoted part, so it splits two words. A double
 * quote with no other after it starts no quoted part, and stays an ordinary
 * character of its word. No part of the pattern repeats a group, so the depth
 * of the search does not grow with the length of the line.
 */
const quotedOrBlanks = /"[^"]*"|\s+/g

/**
 * Splits the text after the backticks or tildes into words, each with its
 * offset in the page. `start` is the offset of the first character of the
 * text. Whitespace, such as a space, a tab or a nonbreaking space, splits
 * words, except inside a quoted part, which runs from a double quote to the
 * next one. The text is read as the page has it: no Markdown escape or
 * character reference is applied.
 */
export const splitWords = (
  text: string,
  start: Offset,
): ReadonlyArray<PageText> => {
  const runs = Arr.fromIterable(
    Iterable.getSomes(
      Iterable.map(String.matchAll(text, quotedOrBlanks), blanksOf),
    ),
  )
  const starts = Arr.prepend(
    Arr.map(runs, ({ end }) => end),
    0,
  )
  const ends = Arr.append(
    Arr.map(runs, (run) => run.start),
    String.length(text),
  )
  const wordAt = (from: number, to: number): PageText => ({
    text: String.slice(text, from, to),
    offset: start + from,
  })
  return Arr.filter(Arr.zipWith(starts, ends, wordAt), (word) =>
    String.isNonEmpty(word.text),
  )
}

/**
 * The run of whitespace that a match found, or nothing for a quoted
 * part. `matchAll` gives every match an index.
 */
const blanksOf = (found: RegExpMatchArray): Option.Option<Blanks> => {
  const [text] = found
  const runAt = (index: number): Blanks => ({
    start: index,
    end: index + String.length(text),
  })
  return pipe(
    Option.fromUndefinedOr(found.index),
    Option.filter(() => !String.startsWith(text, quote)),
    Option.map(runAt),
  )
}
