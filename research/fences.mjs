// Does micromark give the exact position of every fenced line?
// node research/fences.mjs [Markdown file]...
//
// Every expected position comes from building the page, and never from
// micromark. The last lines run the same comparison with each position moved
// by one, which must find every page wrong.
import { readFileSync } from "node:fs"
import { parse, postprocess, preprocess } from "micromark"

const events = (text) =>
  postprocess(
    parse()
      .document()
      .write(preprocess()(text, undefined, true)),
  )

// `shift` moves each position, to show that the comparison can fail.
const fences = (text, shift = 0) => {
  const found = []
  let isInside = false
  for (const [kind, { type, start, end }] of events(text)) {
    const at = start.offset + shift
    const part = text.slice(at, end.offset + shift)
    if (type === "codeFenced") isInside = kind === "enter"
    if (kind !== "enter" || !isInside) continue
    if (type === "codeFenced") {
      found.push({ at, words: [], lines: [], markers: 0 })
    }
    const fence = found.at(-1)
    if (type === "codeFencedFence") fence.markers += 1
    if (type === "codeFencedFenceInfo") fence.words.push(part)
    if (type === "codeFencedFenceMeta") fence.words.push(part)
    if (type === "codeFlowValue") fence.lines.push([at, part])
  }
  return found
}

const isSame = (left, right) => JSON.stringify(left) === JSON.stringify(right)

// Each case has the page and the lines of its first fence, with positions
// counted by hand.
const cases = {
  "in a list": ["- x\n\n  ```ts\n  a\n  ```\n", [[15, "a"]]],
  "on a list marker": ["- ```ts\n  a\n  ```\n", [[10, "a"]]],
  "after a tab": ["-\t```ts\n\ta\n\t```\n", [[9, "a"]]],
  "in a nested list": [
    "1. x\n   - y\n\n     ```ts\n     a\n     ```\n",
    [[29, "a"]],
  ],
  "in a quote": ["> ```ts\n> a\n> ```\n", [[10, "a"]]],
  "four backticks": ["````ts\n```\n````\n", [[7, "```"]]],
  "emoji and CRLF": [
    "😀\r\n```ts\r\n😀a\r\nb\r\n```\r\n",
    [
      [11, "😀a"],
      [16, "b"],
    ],
  ],
  "never closed": ["```ts\na\n", [[6, "a"]]],
}
for (const [name, [text, expected]] of Object.entries(cases)) {
  console.log(isSame(fences(text)[0].lines, expected) ? "right" : "WRONG", name)
}

// Three ways to miss a fence. The first two pages have no fence where the
// author wrote one.
const missed = {
  "a backtick in the opening line":
    '```ts ignore reason="`x`"\na\n```\n\n```ts\nnext\n```\n',
  "a fence indented too far in a list":
    "1. text\n       ```ts\n       a\n       ```\n",
  "a byte order mark": "\uFEFF```ts\na\n```\n",
}
for (const [name, text] of Object.entries(missed)) {
  console.log(`${name}:`, JSON.stringify(fences(text)))
}

for (const path of process.argv.slice(2)) {
  const found = fences(readFileSync(path, "utf8"))
  const typescript = found.filter(({ words }) => words[0] === "ts")
  console.log(path, typescript.length, "ts fences")
}

let seed = 11
const next = (below) => (seed = (seed * 48271) % 2147483647) % below
const pick = (list) => list[next(list.length)]
// What comes before the first line of a fence, and before each later line.
const containers = [
  ["", ""],
  ["- ", "  "],
  ["1. ", "   "],
  ["> ", "> "],
  ["- - ", "    "],
  ["> - ", ">   "],
  ["  ", "  "],
]
const characters = ["a", "é", "😀", "\t", " ", "`", ">", "-"]
const randomLine = () =>
  `x${Array.from({ length: next(7) }, () => pick(characters)).join("")}.`

const randomPage = (start) => {
  let text = start
  const expected = []
  for (let part = next(4); part >= 0; part--) {
    const end = pick(["\n", "\r\n"])
    const [first, later] = pick(containers)
    const marker = pick(["```", "````", "~~~"])
    text += `words${end}${end}${first}${marker}ts${end}`
    for (let count = next(4); count >= 0; count--) {
      const line = randomLine()
      text += later
      expected.push([text.length, line])
      text += line + end
    }
    // The comment ends a list, so that the next part starts at the left edge.
    text += `${later}${marker}${end}${end}<!-- -->${end}${end}`
  }
  return { text, expected }
}

const compare = (name, start, shift) => {
  let wrong = 0
  let lines = 0
  for (let trial = 0; trial < 20000; trial++) {
    const { text, expected } = randomPage(start)
    const found = fences(text, shift).flatMap((fence) => fence.lines)
    lines += expected.length
    if (!isSame(found, expected)) wrong += 1
  }
  console.log(`${name}: ${wrong} of 20000 pages wrong, ${lines} lines`)
}
compare("random pages", "", 0)
compare("random pages with a byte order mark", "\uFEFF", 0)
compare("random pages, each position moved by one", "", 1)
