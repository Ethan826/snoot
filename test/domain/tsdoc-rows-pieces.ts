import { inExample, outside } from "./comment-readings.ts"
import { fence, line, unclosed, word } from "./readings.ts"
import type { Row } from "./tsdoc-rows.ts"
import { tsFence } from "./tsdoc-rows.ts"

/**
 * The last seven entries of the results of the task. Each comment starts at
 * offset 0, and the offsets were counted by hand.
 */
export const pieceRows: ReadonlyArray<Row> = [
  {
    lines: [
      "> @example x",
      "~~~md",
      "```ts",
      "a",
      "~~~",
      "words",
      "```ts",
      "a",
      "```",
    ],
    readings: [
      inExample(
        fence(23, [word("md", 26)], [line("```ts", 32), line("a", 41)]),
        "x",
      ),
      inExample(
        fence(
          32,
          [word("ts", 35)],
          [line("a", 41), line("~~~", 46), line("words", 53)],
        ),
        "x",
      ),
    ],
    decisions: ["Passed@23", "Checked@32"],
    wrong: "double",
  },
  {
    lines: ["@example T", "```ts", "a", "``` x", "  ```ts", "b", "  ```"],
    readings: [
      inExample(tsFence(21), "T"),
      inExample(fence(46, [word("ts", 49)], [line("b", 55)]), "T"),
    ],
    decisions: ["Checked@21", "Checked@46"],
    wrong: "hidesRead",
  },
  {
    lines: ["@example T", "  ```js", "```ts", "a", "  ``` x", "```"],
    readings: [
      inExample(
        fence(
          23,
          [word("js", 26)],
          [line("```ts", 32), line("a", 41), line("``` x", 48)],
        ),
        "T",
      ),
      inExample(tsFence(32), "T"),
    ],
    decisions: ["Passed@23", "Checked@32"],
    wrong: "hidesRead",
  },
  {
    lines: ["@example T", "```ts", "a", "``` ~~~ts", "b", "~~~"],
    readings: [inExample(tsFence(21), "T"), inExample(unclosed(53, []), "T")],
    decisions: ["Checked@21", "NeverClosed@53"],
    wrong: "restOfLine",
  },
  {
    lines: [
      "@example T",
      "<pre>",
      "```ts",
      "a",
      "```",
      "~~~ts",
      "b",
      "~~~",
      "</pre>",
    ],
    readings: [
      inExample(tsFence(30), "T"),
      inExample(fence(51, [word("ts", 54)], [line("b", 60)]), "T"),
    ],
    decisions: ["Checked@30", "Checked@51"],
    wrong: "onlyTsdoc",
  },
  {
    lines: ["@example T", "@jsx h", "```ts", "a", "```"],
    readings: [outside(tsFence(31))],
    decisions: ["Passed@31"],
    wrong: "oldReader",
  },
  {
    lines: ["@example T", "```ts", "a", "```", "@returns", "```ts", "a", "```"],
    ending: "\r",
    readings: [inExample(tsFence(21), "T"), outside(tsFence(54))],
    decisions: ["Checked@21", "Passed@54"],
    wrong: "rawCR",
  },
]
