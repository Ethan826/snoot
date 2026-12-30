import { Arbitrary, Schema } from "effect"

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
] as const

/** Text built from the pieces, so that most pages hold some Markdown. */
export const markdown = Arbitrary.map(
  Arbitrary.array(Arbitrary.schema(Schema.Literals(pieces))),
  (parts) => parts.join(""),
)
