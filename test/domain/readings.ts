import type {
  ContentLine,
  FenceReading,
  PageText,
} from "../../src/domain/fence.ts"

/** A word of an opening line, at its offset. */
export const word = (text: string, offset: number): PageText => ({
  text,
  offset,
})

/** A content line, at its offset, with the spaces left from a tab. */
export const line = (
  text: string,
  offset: number,
  spaces = 0,
): ContentLine => ({
  text,
  offset,
  spaces,
})

/**
 * The closed fence that a test expects, from offsets counted by hand, with
 * the offsets of its hidden opening lines.
 */
export const fence = (
  offset: number,
  words: ReadonlyArray<PageText>,
  lines: ReadonlyArray<ContentLine>,
  hiddenOpenings: ReadonlyArray<number> = [],
): FenceReading => ({
  _tag: "Fence",
  offset,
  words,
  closing: { _tag: "Closed", lines, hiddenOpenings },
})

/** A fence that nobody closed, which has no content lines. */
export const unclosed = (
  offset: number,
  words: ReadonlyArray<PageText>,
): FenceReading => ({
  _tag: "Fence",
  offset,
  words,
  closing: { _tag: "Unclosed" },
})

/** The failed opening that a test expects. */
export const failed = (offset: number): FenceReading => ({
  _tag: "FailedOpening",
  offset,
})
