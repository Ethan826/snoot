// Does micromark give the exact position of every fenced line?
// node research/fences.mjs [Markdown file]...
import { readFileSync } from "node:fs"
import { parse, postprocess, preprocess } from "micromark"

const events = (text) =>
  postprocess(
    parse()
      .document()
      .write(preprocess()(text, undefined, true)),
  )

const fences = (text) => {
  const found = []
  let isInside = false
  for (const [kind, { type, start, end }] of events(text)) {
    const part = text.slice(start.offset, end.offset)
    if (type === "codeFenced") isInside = kind === "enter"
    if (kind !== "enter" || !isInside) continue
    if (type === "codeFenced") {
      found.push({ at: start.offset, words: [], lines: [], markers: 0 })
    }
    const fence = found.at(-1)
    if (type === "codeFencedFence") fence.markers += 1
    if (type === "codeFencedFenceInfo") fence.words.push(part)
    if (type === "codeFencedFenceMeta") fence.words.push(part)
    if (type === "codeFlowValue") fence.lines.push([start.offset, part])
  }
  return found
}

const cases = {
  "in a list": ["- x\n\n  ```ts\n  a\n  ```\n", ["a"]],
  "on a list marker": ["- ```ts\n  a\n  ```\n", ["a"]],
  "after a tab": ["-\t```ts\n\ta\n\t```\n", ["a"]],
  "in a nested list": ["1. x\n   - y\n\n     ```ts\n     a\n     ```\n", ["a"]],
  "in a quote": ["> ```ts\n> a\n> ```\n", ["a"]],
  "four backticks": ["````ts\n```\n````\n", ["```"]],
  "emoji and CRLF": ["😀\r\n```ts\r\n😀a\r\nb\r\n```\r\n", ["😀a", "b"]],
  "never closed": ["```ts\na\n", ["a"]],
}
for (const [name, [text, expected]] of Object.entries(cases)) {
  const [fence] = fences(text)
  const lines = fence.lines.map(([, line]) => line)
  const isExact = fence.lines.every(([at, line]) => text.startsWith(line, at))
  const isRight = isExact && lines.join("\n") === expected.join("\n")
  console.log(isRight ? "right" : "WRONG", name)
}

// The backtick in the first line stops it from opening a fence. The line that
// was meant to close it then opens one, and hides the next example.
const hidden = '```ts ignore reason="`x`"\na\n```\n\n```ts\nnext\n```\n'
console.log("a backtick in the opening line:", JSON.stringify(fences(hidden)))

for (const path of process.argv.slice(2)) {
  const text = readFileSync(path, "utf8")
  const typescript = fences(text).filter(({ words }) => words[0] === "ts")
  const lines = typescript.flatMap((fence) => fence.lines)
  const wrong = lines.filter(([at, line]) => !text.startsWith(line, at))
  console.log(path, typescript.length, "ts fences,", wrong.length, "wrong")
}

const pieces = ["`", "~", ">", "-", " ", "\n", "\r", "\t", "a", "😀", "<!--"]
let seed = 7
const next = (below) => (seed = (seed * 48271) % 2147483647) % below
let wrong = 0
for (let trial = 0; trial < 20000; trial++) {
  const count = next(40)
  const text = Array.from({ length: count }, () => pieces[next(11)]).join("")
  const lines = fences(text).flatMap((fence) => fence.lines)
  wrong += lines.filter(([at, line]) => !text.startsWith(line, at)).length
}
console.log("20000 random texts,", wrong, "wrong positions")
