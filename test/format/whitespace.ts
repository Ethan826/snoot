import { Array as Arr, String } from "effect"

/** A character, and its code point in the form U+00A0, for a test's name. */
export interface Space {
  readonly name: string
  readonly char: string
}

/** Every code unit matches `\s` if it is whitespace, and none outside it. */
const codeUnits = 0x10000

const whitespace = /^\s$/

const spaceOf = (code: number): Space => ({
  name: `U+${String.padStart(code.toString(16).toUpperCase(), 4, "0")}`,
  char: globalThis.String.fromCharCode(code),
})

const isLineEnding = (space: Space) =>
  space.char === "\n" || space.char === "\r"

/** Whether the character is a space or a tab. */
export const isSpaceOrTab = (space: Space) =>
  space.char === " " || space.char === "\t"

/** Each character of `\s` of JavaScript, apart from LF and CR: 23 of them. */
export const lineSpaces = Arr.filter(
  Arr.makeBy(codeUnits, spaceOf),
  (space) => whitespace.test(space.char) && !isLineEnding(space),
)

/** The characters of `lineSpaces` that are neither a space nor a tab. */
export const otherSpaces = Arr.filter(
  lineSpaces,
  (space) => !isSpaceOrTab(space),
)
