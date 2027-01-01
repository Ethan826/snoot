import { FenceMode } from "../../src/domain/fence-mode.ts"
import { inExample, outside, tagNotSeen } from "./comment-readings.ts"
import { fence, line, unclosed, word } from "./readings.ts"
import type { Row } from "./tsdoc-rows.ts"
import { tsFence } from "./tsdoc-rows.ts"

/** A comment whose `@default` has an indented fence before a tag. */
const indented = (tag: string) => [
  "@default",
  " ```js",
  "x",
  "```",
  tag,
  "```ts",
  "a",
  "```",
]

/**
 * The readings of `indented`, with the last fence at `last`, and with a tag
 * that TSDoc does not see if `isUnseen`.
 */
const indentedReadings = (tag: string, last: number, isUnseen: boolean) => [
  outside(unclosed(20, [word("js", 23)])),
  outside(fence(34, [], [line(tag, 41)])),
  ...(isUnseen ? [tagNotSeen(41)] : []),
  outside(unclosed(last, [])),
]

/**
 * Entries 41 to 54 of the results of the task. Each comment starts at
 * offset 0, and the offsets were counted by hand.
 */
export const hiddenRows: ReadonlyArray<Row> = [
  {
    lines: indented("@Example\tB"),
    readings: indentedReadings("@Example\tB", 69, true),
    decisions: [
      "NeverClosed@20",
      "Passed@34",
      "TagNotSeen@41",
      "NeverClosed@69",
    ],
    wrong: "noUnseen",
  },
  {
    lines: indented("@example"),
    readings: indentedReadings("@example", 67, true),
    decisions: [
      "NeverClosed@20",
      "Passed@34",
      "TagNotSeen@41",
      "NeverClosed@67",
    ],
    wrong: "noUnseen",
  },
  {
    lines: indented("@examples"),
    readings: indentedReadings("@examples", 68, false),
    decisions: ["NeverClosed@20", "Passed@34", "NeverClosed@68"],
    wrong: "nearName",
  },
  {
    lines: [
      "@example T",
      "<pre>",
      "```typescript no_run",
      "a",
      "```",
      "</pre>",
    ],
    readings: [
      inExample(
        fence(
          30,
          [word("typescript", 33), word(FenceMode.enums.NoRun, 44)],
          [line("a", 54)],
        ),
        "T",
      ),
    ],
    decisions: ["Checked@30"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "<pre>", "```TS", "a", "```", "</pre>"],
    readings: [inExample(fence(30, [word("TS", 33)], [line("a", 39)]), "T")],
    decisions: ["Passed@30"],
    wrong: "anyCase",
  },
  {
    lines: ["@example T", "~~~ts", "b", "~~~", "```ts", "a", "```"],
    readings: [inExample(tsFence(21, "b"), "T"), inExample(tsFence(42), "T")],
    decisions: ["Checked@21", "Checked@42"],
    wrong: "unsorted",
  },
  {
    lines: [
      "@example T",
      "~~~md",
      "words",
      "````",
      "~~~ x",
      "```ts",
      "a",
      "```",
      "~~~",
    ],
    readings: [
      inExample(
        fence(
          21,
          [word("md", 24)],
          [
            line("words", 30),
            line("````", 39),
            line("~~~ x", 47),
            line("```ts", 56),
            line("a", 65),
            line("```", 70),
          ],
        ),
        "T",
      ),
      inExample(tsFence(56), "T"),
    ],
    decisions: ["Passed@21", "Checked@56"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["```ts", "a", "``` @example T", "```ts", "a", "```"],
    readings: [outside(tsFence(7)), inExample(tsFence(39), "T")],
    decisions: ["Passed@7", "Checked@39"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "```js", "```", "```ts", "a", "```"],
    readings: [
      inExample(fence(21, [word("js", 24)], [line("```", 30)]), "T"),
      inExample(unclosed(51, []), "T"),
    ],
    decisions: ["Passed@21", "NeverClosed@51"],
    wrong: "sameMarks",
  },
  {
    lines: ["@example T", "~~~ts", "a", "```", "b", "```", "~~~"],
    readings: [
      inExample(
        fence(
          21,
          [word("ts", 24)],
          [line("a", 30), line("```", 35), line("b", 42), line("```", 47)],
        ),
        "T",
      ),
      inExample(fence(35, [], [line("b", 42)]), "T"),
    ],
    decisions: ["Checked@21", "Passed@35"],
    wrong: "onlyTsdoc",
  },
  {
    lines: ["@example T", "```ts", "a", "```", "~~~ts", "b", "~~~"],
    readings: [inExample(tsFence(21), "T"), inExample(tsFence(42, "b"), "T")],
    decisions: ["Checked@21", "Checked@42"],
    wrong: "onlyTsdoc",
  },
  {
    lines: ["@example", "<caption>T</caption>", "```ts", "a", "", "b", "```"],
    readings: [
      inExample(
        fence(
          43,
          [word("ts", 46)],
          [line("a", 52), line("", 57), line("b", 61)],
        ),
      ),
    ],
    decisions: ["Checked@43"],
    wrong: "noTsdocFence",
  },
  {
    lines: [
      "@example A",
      "```js",
      "x",
      "@example B",
      "```ts",
      "y",
      "@example C",
      "```js",
      "z",
      "```",
    ],
    readings: [
      inExample(
        fence(
          21,
          [word("js", 24)],
          [line("x", 30), line("@example B", 35)],
          [49],
        ),
        "A",
      ),
      inExample(fence(77, [word("js", 80)], [line("z", 86)]), "C"),
    ],
    decisions: ["HidesExample@21", "Passed@77"],
    wrong: "noHides",
  },
  {
    lines: ["```js", "a", "@example T", "```ts", "a", "```"],
    readings: [
      outside(
        fence(
          7,
          [word("js", 10)],
          [line("a", 16), line("@example T", 21)],
          [35],
        ),
      ),
      outside(unclosed(49, [])),
    ],
    decisions: ["HidesExample@7", "NeverClosed@49"],
    wrong: "noHides",
  },
]
