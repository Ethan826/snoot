import { Array as Arr, Option, pipe, Record, String } from "effect"
import { FenceLanguage } from "../domain/fence-language.ts"

/** A line that opens or closes a fence, in three parts. */
export interface FenceLine {
  /** The indentation and the markers of lists and quotes. */
  readonly prefix: string
  /** The backticks or tildes. */
  readonly marks: string
  /** The text after the marks. */
  readonly rest: string
}

/**
 * A line in three parts: the text before the first backtick or tilde, the
 * run of that character there, if it has three or more, and the rest of the
 * line. The run takes every mark of its character, since nothing ends it but
 * another character. The `s` flag lets the rest hold any character.
 *
 * No part of this pattern, or of the others in this file, repeats a group, so
 * the depth of the search does not grow with the length of the line.
 */
const linePattern = /^([^`~]*)(`{3,}|~{3,})(.*)$/s

/** The numbers of the three groups of `linePattern`. */
const prefixGroup = 1
const marksGroup = 2
const restGroup = 3

/**
 * One step of a prefix: a space, a tab, `>`, or `-`, `+`, `*`, or up to nine
 * digits and `.` or `)`, before a space or a tab. The four kinds start with
 * different characters, so the steps of a prefix follow one another from its
 * start, and a prefix is the text that they remove in full.
 */
const prefixStep = /[ \t]|>|[-+*](?=[ \t])|[0-9]{1,9}[.)](?=[ \t])/g

const languages = Arr.join(Record.values(FenceLanguage.enums), "|")

/**
 * The rest of an opening line: perhaps whitespace, and a language that Snoot
 * selects, then whitespace or the end of the line. Whitespace is the class
 * `\s` of JavaScript, such as a space, a tab or a nonbreaking space (U+00A0).
 * A closing line and a prefix allow only spaces and tabs.
 */
const openingRest = new RegExp(`^\\s*(?:${languages})(?:\\s.*)?$`, "s")

/** The rest of a closing line: perhaps spaces or tabs. */
const closingRest = /^[ \t]*$/

/** Spaces and tabs. */
const blanks = /[ \t]/g

/** Spaces, tabs, and the markers of lists. */
const blanksAndListMarkers = /[ \t]|[-+*]|[0-9]{1,9}[.)]/g

/**
 * The parts of a line that opens a TypeScript fence, after any indentation
 * and any markers of lists and quotes. A backtick later in the line does not
 * matter here; the caller decides whether it does.
 */
export const readOpening = (text: string): Option.Option<FenceLine> =>
  partsOf(text, openingRest)

/** The parts of a line that has only marks after its prefix. */
export const readClosing = (text: string): Option.Option<FenceLine> =>
  partsOf(text, closingRest)

/** The prefix without spaces and tabs. */
export const compactPrefix = (line: FenceLine): string =>
  String.replace(line.prefix, blanks, String.empty)

/** The prefix without spaces, tabs, and the markers of lists. */
export const prefixWithoutLists = (line: FenceLine): string =>
  String.replace(line.prefix, blanksAndListMarkers, String.empty)

/** Whether the text is made of the steps of a prefix and nothing else. */
export const isPrefix = (text: string): boolean =>
  String.isEmpty(String.replace(text, prefixStep, String.empty))

/**
 * The parts of the line, if the text before the marks is a prefix and the
 * rest has the form of `rest`. Every group of `linePattern` takes part in a
 * match, so each is there.
 */
const partsOf = (text: string, rest: RegExp): Option.Option<FenceLine> => {
  const partsIn = (found: RegExpMatchArray) =>
    Option.all({
      prefix: Arr.get(found, prefixGroup),
      marks: Arr.get(found, marksGroup),
      rest: Arr.get(found, restGroup),
    })
  const fits = (line: FenceLine) =>
    isPrefix(line.prefix) && rest.test(line.rest)
  return pipe(
    String.match(text, linePattern),
    Option.flatMap(partsIn),
    Option.filter(fits),
  )
}
