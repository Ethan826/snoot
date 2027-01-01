import { inExample, outside, tagNotSeen } from "./comment-readings.ts"
import { failed, fence, line, unclosed, word } from "./readings.ts"
import type { Row } from "./tsdoc-rows.ts"
import { tsFence } from "./tsdoc-rows.ts"

/** A closed `md` fence with four backticks, and its content lines. */
const mdFence = (offset: number, content: ReadonlyArray<[string, number]>) =>
  fence(
    offset,
    [word("md", offset + 4)],
    content.map(([text, at]) => line(text, at)),
  )

/**
 * The tags of which TSDoc keeps only the last block, each with the offset of
 * the fence after it in the entry that repeats it.
 */
const lastOnly = [
  ["@privateRemarks", 40],
  ["@deprecated", 36],
  ["@returns", 33],
] as const

/** An example, a tag, a fence, and the same tag again. */
const lastOnlyRow = ([tag, offset]: readonly [string, number]): Row => ({
  lines: ["@example T", tag, "```ts", "a", "```", tag, "x"],
  readings: [outside(tsFence(offset))],
  decisions: [`Passed@${String(offset)}`],
  wrong: "default",
})

/**
 * Entries 21 to 40 of the results of the task. Each comment starts at
 * offset 0, and the offsets were counted by hand.
 */
export const fenceRows: ReadonlyArray<Row> = [
  {
    lines: ["@example T", "<!--", "```ts", "a", "```", "-->"],
    readings: [inExample(tsFence(29), "T")],
    decisions: ["Checked@29"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "<pre>", "```ts", "a", "```", "</pre>"],
    readings: [inExample(tsFence(30), "T")],
    decisions: ["Checked@30"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["````md", "@example T", "```ts", "a", "```", "````"],
    readings: [
      outside(
        mdFence(7, [
          ["@example T", 17],
          ["```ts", 31],
          ["a", 40],
          ["```", 45],
        ]),
      ),
      inExample(tsFence(31), "T"),
    ],
    decisions: ["Passed@7", "Checked@31"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "````md", "```ts", "a", "```", "````"],
    readings: [
      inExample(
        mdFence(21, [
          ["```ts", 31],
          ["a", 40],
          ["```", 45],
        ]),
        "T",
      ),
      inExample(tsFence(31), "T"),
    ],
    decisions: ["Passed@21", "Checked@31"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "```ts", "a", "``` x"],
    readings: [inExample(tsFence(21), "T")],
    decisions: ["Checked@21"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "~~~md", "words", "```ts", "a", "```"],
    readings: [
      inExample(unclosed(21, [word("md", 24)]), "T"),
      inExample(tsFence(39), "T"),
    ],
    decisions: ["NeverClosed@21", "Checked@39"],
    wrong: "noTsdocFence",
  },
  {
    lines: ["@example T", "```ts{1,3}", "a", "```"],
    readings: [
      inExample(fence(21, [word("ts{1,3}", 24)], [line("a", 35)]), "T"),
    ],
    decisions: ["Passed@21"],
    wrong: "prefixWord",
  },
  {
    lines: [
      "@example A",
      " ```js",
      "x",
      "```",
      "@example B",
      "```ts",
      "a",
      "```",
    ],
    readings: [
      inExample(unclosed(22, [word("js", 25)]), "A"),
      inExample(fence(36, [], [line("@example B", 43)]), "A"),
      tagNotSeen(43),
      inExample(unclosed(71, []), "A"),
    ],
    decisions: [
      "NeverClosed@22",
      "Passed@36",
      "TagNotSeen@43",
      "NeverClosed@71",
    ],
    wrong: "noUnseen",
  },
  {
    lines: ["```js", "```", "", "@example T", "```ts", "a", "```"],
    readings: [
      outside(
        fence(
          7,
          [word("js", 10)],
          [line("```", 16), line("", 23), line("@example T", 27)],
        ),
      ),
      tagNotSeen(27),
      outside(unclosed(55, [])),
    ],
    decisions: ["Passed@7", "TagNotSeen@27", "NeverClosed@55"],
    wrong: "noUnseen",
  },
  {
    lines: ["@param x", "@example T", "```ts", "a", "```"],
    ending: "\r\n",
    readings: [inExample(fence(36, [word("ts", 39)], [line("a", 46)]), "T")],
    decisions: ["Checked@36"],
    wrong: "partOffset",
  },
  {
    lines: ["@param x", "@example T", "```ts", "a", "```"],
    readings: [inExample(tsFence(33), "T")],
    decisions: ["Checked@33"],
    wrong: "partOffset",
  },
  {
    lines: ["- prose", "  @example T", "  ```ts", "a", "  ```"],
    readings: [inExample(fence(36, [word("ts", 39)], [line("a", 45)]), "T")],
    decisions: ["Checked@36"],
    wrong: "noCut",
  },
  {
    lines: ["<p>", "@example A", "~~~ts", "x", "@example B", "y", "~~~"],
    readings: [
      inExample(unclosed(28, [word("ts", 31)]), "A"),
      inExample(unclosed(61, []), "B"),
    ],
    decisions: ["NeverClosed@28", "NeverClosed@61"],
    wrong: "noCut",
  },
  {
    lines: ["<!--", "~~~ts", "a", "~~~", "@param x", "-->"],
    readings: [outside(failed(15))],
    decisions: ["NotOpened@15"],
    wrong: "noCut",
  },
  {
    lines: ["<pre>", "@example T", "~~~ts", "a", "~~~", "</pre>"],
    readings: [inExample(tsFence(30), "T")],
    decisions: ["Checked@30"],
    wrong: "noCut",
  },
  {
    lines: ["@remarks", "``` @param x @see y", "``` @param x @see y"],
    readings: [
      outside(
        unclosed(19, [
          word("@param", 23),
          word("x", 30),
          word("@see", 32),
          word("y", 37),
        ]),
      ),
    ],
    decisions: ["NeverClosed@19"],
    wrong: "cutAll",
  },
  ...lastOnly.map(lastOnlyRow),
  {
    lines: [
      "@returns x",
      "@example T",
      "```ts",
      "a",
      "```",
      "@returns y",
      "```ts",
      "a",
      "```",
    ],
    readings: [inExample(tsFence(35), "T"), outside(tsFence(70))],
    decisions: ["Checked@35", "Passed@70"],
    wrong: "everAfter",
  },
]
