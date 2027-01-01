import { inExample, onTagLine, outside } from "./comment-readings.ts"
import { fence, line, unclosed, word } from "./readings.ts"
import type { Row } from "./tsdoc-rows.ts"
import { tsFence } from "./tsdoc-rows.ts"

/**
 * The first twenty entries of the results of the task. Each comment starts
 * at offset 0, and the offsets were counted by hand.
 */
export const tagRows: ReadonlyArray<Row> = [
  {
    lines: ["Use \\` here @example `x`", "```ts", "a", "```"],
    readings: [inExample(tsFence(35), "`x`")],
    decisions: ["Checked@35"],
    wrong: "oldReader",
  },
  {
    lines: ["``` @example `x` ```", "```ts", "a", "```"],
    readings: [inExample(tsFence(31), "`x` ```")],
    decisions: ["Checked@31"],
    wrong: "oldReader, cutAll",
  },
  {
    lines: ["`a @example b`", "```ts", "a", "```"],
    readings: [outside(tsFence(25))],
    decisions: ["Passed@25"],
    wrong: "everyAt",
  },
  {
    lines: ["\\` ` @example `", "```ts", "a", "```"],
    readings: [outside(tsFence(26))],
    decisions: ["Passed@26"],
    wrong: "oldReader",
  },
  {
    lines: ["@example T", "Use ```` here @param x `y`", "```ts", "a", "```"],
    readings: [inExample(tsFence(51), "T")],
    decisions: ["Checked@51"],
    wrong: "oldReader",
  },
  {
    lines: ["~~~md", "  @example T", "~~~", "```ts", "a", "```"],
    readings: [
      outside(fence(7, [word("md", 10)], [line("  @example T", 16)])),
      inExample(tsFence(39), "T"),
    ],
    decisions: ["Passed@7", "Checked@39"],
    wrong: "oldReader",
  },
  {
    lines: ["```js", "@example T", "```", "```ts", "a", "```"],
    readings: [
      outside(fence(7, [word("js", 10)], [line("@example T", 16)])),
      outside(tsFence(37)),
    ],
    decisions: ["Passed@7", "Passed@37"],
    wrong: "unseenInFence",
  },
  {
    lines: ["@example T", "- ```ts", "  @returns y", "  ```"],
    readings: [
      inExample(fence(23, [word("ts", 26)], [line("@returns y", 34)]), "T"),
    ],
    decisions: ["Checked@23"],
    wrong: "onlyTsdoc",
  },
  {
    lines: ["<p>", "@example T", "~~~ts", "a", "~~~"],
    readings: [inExample(tsFence(28), "T")],
    decisions: ["Checked@28"],
    wrong: "noCut",
  },
  {
    lines: ["@example T", "```ts", "a", "```", "@param x", "```ts", "a", "```"],
    readings: [inExample(tsFence(21), "T"), outside(tsFence(54))],
    decisions: ["Checked@21", "Passed@54"],
    wrong: "everAfter, anyTag",
  },
  {
    lines: ["```ts", "a", "```", "@example T", "```ts", "a", "```"],
    readings: [outside(tsFence(7)), inExample(tsFence(42), "T")],
    decisions: ["Passed@7", "Checked@42"],
    wrong: "anyFence",
  },
  {
    lines: ["@remarks", "```ts", "a", "```"],
    readings: [outside(tsFence(19))],
    decisions: ["Passed@19"],
    wrong: "anyTag",
  },
  {
    lines: ["@Example T", "```ts", "a", "```"],
    readings: [inExample(tsFence(21), "T")],
    decisions: ["Checked@21"],
    wrong: "exactName",
  },
  {
    lines: ["@example T", "@since 1.0", "```ts", "a", "```"],
    readings: [inExample(tsFence(35), "T")],
    decisions: ["Checked@35"],
    wrong: "allTags",
  },
  {
    lines: ["@example T @public", "```ts", "a", "```"],
    readings: [inExample(tsFence(29), "T @public")],
    decisions: ["Checked@29"],
    wrong: "allTags",
  },
  {
    lines: [
      "@example T",
      "Use the @Injectable decorator.",
      "```ts",
      "a",
      "```",
    ],
    readings: [inExample(tsFence(55), "T")],
    decisions: ["Checked@55"],
    wrong: "allTags",
  },
  {
    lines: ["@example T", "@remarks", "```ts", "a", "```", "@remarks", "x"],
    readings: [outside(tsFence(33))],
    decisions: ["Passed@33"],
    wrong: "default",
  },
  {
    lines: ["@example T @param x", "```ts", "a", "```"],
    readings: [outside(tsFence(30))],
    decisions: ["Passed@30"],
    wrong: "everAfter",
  },
  {
    lines: ["@example ```ts", "a", "```"],
    readings: [onTagLine(16), inExample(unclosed(30, []))],
    decisions: ["NotOpened@16", "NeverClosed@30"],
    wrong: "noOnTag",
  },
  {
    lines: ["@example T", "```ts", "a  ", "   ", "b", "```"],
    readings: [
      inExample(
        fence(
          21,
          [word("ts", 24)],
          [line("a  ", 30), line("   ", 37), line("b", 44)],
        ),
        "T",
      ),
    ],
    decisions: ["Checked@21"],
    wrong: "trimLines",
  },
]
