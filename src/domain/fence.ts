import { Schema } from "effect"

/**
 * A position in a page, counted in UTF-16 units from the start of the page. A
 * byte order mark at the start counts as one unit.
 */
export const Offset = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** A position in a page. See {@link Offset}. */
export type Offset = typeof Offset.Type

/** A piece of the text of a page, as the page has it, and where it starts. */
export const PageText = Schema.Struct({ text: Schema.String, offset: Offset })

/** A piece of the text of a page. See {@link PageText}. */
export type PageText = typeof PageText.Type

/**
 * One line of the content of a fence.
 *
 * The text leaves out the line ending, the markers of a list or quote, and
 * the indentation that CommonMark does not count as content. A blank line can
 * have an empty text, and then its offset is the position of its line ending.
 *
 * CommonMark counts a tab as up to four spaces. When the indentation uses
 * only some of them, the rest belong to the content, but they are not
 * characters of the page. `spaces` counts them. They come from the tab just
 * before the offset, and the text leaves them out.
 */
export const ContentLine = Schema.Struct({
  text: Schema.String,
  offset: Offset,
  spaces: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})

/** One line of the content of a fence. See {@link ContentLine}. */
export type ContentLine = typeof ContentLine.Type

/**
 * A fence that CommonMark closes, with one content line for each line between
 * the opening line and the closing line, in the order of the page.
 *
 * `hiddenOpenings` holds the offset of the first backtick or tilde of each
 * hidden opening line, in the order of the page. Most often the author forgot
 * to close this fence, and the closing line of the example closed it instead.
 *
 * A content line is a hidden opening line if all of these are true. It opens
 * a TypeScript fence: after any indentation and any markers of lists and
 * quotes, it has three or more backticks or tildes, perhaps whitespace, `ts`
 * or `typescript`, and then whitespace or the end of the line. Whitespace
 * here is the class `\s` of JavaScript, such as a space, a tab or a
 * nonbreaking space (U+00A0). Its marks are the character of this fence's
 * marks, at least as many times. With backticks, no other backtick follows
 * the marks. And no later content line closes it: such a line has only that
 * character after its prefix, at least as many times as the opening line, and
 * perhaps spaces or tabs, and its prefix without spaces and tabs is that of
 * the opening line, with or without the opening line's list markers.
 * `hiddenOpenings` in `src/format/hidden-openings.ts` finds them.
 */
export const Closed = Schema.TaggedStruct("Closed", {
  lines: Schema.Array(ContentLine),
  hiddenOpenings: Schema.Array(Offset),
})

/** A closed fence. See {@link Closed}. */
export type Closed = typeof Closed.Type

/**
 * A fence that CommonMark finds no closing line for. It has no content lines.
 * Snoot refuses such a fence in any language, so no decision needs its
 * content.
 */
export const Unclosed = Schema.TaggedStruct("Unclosed", {})

/** A fence that nobody closed. See {@link Unclosed}. */
export type Unclosed = typeof Unclosed.Type

/**
 * A code fence that CommonMark finds in a page.
 *
 * The offset is the position of the first backtick or tilde. The words are
 * the opening line after the backticks or tildes, split at whitespace outside
 * double quotes. Whitespace is the class `\s` of JavaScript, such as a space,
 * a tab or a nonbreaking space (U+00A0). `closing` says whether CommonMark
 * finds a closing line for the fence. Only a closed fence has content lines
 * and hidden opening lines.
 *
 * The words, and the lines, are in the order of the page, so their offsets
 * increase. A word with a larger offset is a later word. Code that reads a
 * fence may rely on this order to find the later of two words.
 */
export const Fence = Schema.TaggedStruct("Fence", {
  offset: Offset,
  words: Schema.Array(PageText),
  closing: Schema.Union([Closed, Unclosed]),
})

/** A code fence. See {@link Fence}. */
export type Fence = typeof Fence.Type

/**
 * A line that looks like the start of a TypeScript fence, where CommonMark
 * finds no fence. The offset is the position of its first backtick or tilde.
 */
export const FailedOpening = Schema.TaggedStruct("FailedOpening", {
  offset: Offset,
})

/** A failed opening. See {@link FailedOpening}. */
export type FailedOpening = typeof FailedOpening.Type

/** What reading a page finds at one place: a fence or a failed opening. */
export const FenceReading = Schema.Union([Fence, FailedOpening])

/** A fence or a failed opening. See {@link FenceReading}. */
export type FenceReading = typeof FenceReading.Type
