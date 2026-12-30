import { Arbitrary, Schema } from "effect"
import type { FenceReading } from "../../src/domain/fence.ts"
import { failed, fence, line, word } from "../domain/readings.ts"

/** Pieces of Markdown that make fences, containers, HTML and odd text. */
const pieces = [
  "`",
  "```",
  "````",
  "~~~",
  " ",
  "\t",
  "\n",
  "\r",
  "\r\n",
  ">",
  "- ",
  "1. ",
  "ts",
  "typescript",
  "js",
  '"',
  "name=",
  "<!--",
  "-->",
  "\u{FEFF}",
  "😀",
  "\0",
  "x",
  "=",
  "---",
  "    ",
  "&#115;",
  "\\",
  "```js\n",
  "```ts\n",
  "\n\n",
  "<details>\n",
  "<div>\n",
  "<pre>\n",
  "</pre>",
] as const

/**
 * Whole lines, and whole examples, that open, close and hide examples, so
 * that a page of them often loses an example in a fence or an HTML block.
 */
const lines = [
  "```js\na\n\n```ts\nb\n```",
  "```js",
  "```ts\nb\n```",
  "```ts\nb\n```",
  "```ts",
  "```",
  "~~~ts\nb\n~~~",
  "~~~",
  "> ```ts\n> b\n> ```",
  "- ```ts",
  "<details>\n```ts\nb\n```",
  "<details>",
  "<pre>",
  "<!--",
  "-->",
  "",
  "a",
] as const

/** Text built from the pieces. */
const pieceText = Arbitrary.map(
  Arbitrary.array(Arbitrary.schema(Schema.Literals(pieces))),
  (parts) => parts.join(""),
)

/** Text built from whole lines, with one line ending throughout. */
const lineText = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.array(Arbitrary.schema(Schema.Literals(lines))),
    Arbitrary.schema(Schema.Literals(["\n", "\r\n", "\r"])),
  ]),
  ([parts, ending]) => parts.join("\n").replaceAll("\n", ending),
)

/**
 * Text built from the pieces or from whole lines, so that most pages hold
 * some Markdown.
 */
export const markdown = Arbitrary.map(
  Arbitrary.all([Arbitrary.schema(Schema.Boolean), pieceText, lineText]),
  ([byLines, fromPieces, fromLines]) => (byLines ? fromLines : fromPieces),
)

/** A page, and the readings that its first parts must give. */
export interface LostPage {
  readonly page: string
  readonly first: ReadonlyArray<FenceReading>
}

/**
 * The first two readings of a lost page, counted by hand for each line
 * ending: the `js` fence that hides the example, and the opening line in
 * `<details>`. A lone CR counts as one unit, like LF.
 */
const firstReadings = (ending: "\n" | "\r\n" | "\r") => {
  const [a, blank, hidden, b, inHtml] =
    ending === "\r\n" ? [7, 10, 12, 19, 40] : [6, 8, 9, 15, 32]
  const lines = [line("a", a), line("", blank), line("```ts", hidden)]
  return [
    fence(0, [word("js", 3)], [...lines, line("b", b)], [hidden]),
    failed(inHtml),
  ]
}

/**
 * A page that starts with both new kinds of result, and goes on with any
 * Markdown: a `js` fence with no closing line, a blank line and a `ts`
 * example; then a blank line, and `<details>` right before a `ts` example.
 * A blank line ends the HTML block, so nothing after it changes the two.
 */
export const lostPages = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.schema(Schema.Literals(["\n", "\r\n", "\r"])),
    markdown,
  ]),
  ([ending, rest]): LostPage => {
    const lost = "```js\na\n\n```ts\nb\n```\n\n"
    const details = "<details>\n```ts\nb\n```\n\n"
    const page = `${lost}${details}`.replaceAll("\n", ending) + rest
    return { page, first: firstReadings(ending) }
  },
)
