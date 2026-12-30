import { describe, expect, it } from "@effect/vitest"
import { FenceMode } from "../../src/domain/fence-mode.ts"
import { readFences } from "../../src/format/markdown-fences.ts"
import { failed, fence, line, word } from "../domain/readings.ts"

/** An opening line that CommonMark refuses, for a backtick after `ts`. */
const broken = "```ts x`"

describe("readFences, failed openings", () => {
  it("reports a failed opening, then the fence its closing line opens", () => {
    const ignore = FenceMode.enums.Ignore
    const opening = `\`\`\`ts ${ignore} reason="\`x\`"`
    const page = `${opening}\na\n\`\`\`\n\n\`\`\`ts\nnext\n\`\`\`\n`
    const lines = [line("", 32), line("```ts", 33), line("next", 39)]
    expect(readFences(page)).toEqual([failed(0), fence(28, [], lines, [33])])
  })

  it("finds one in a list inside a quote", () => {
    expect(readFences(`> - ${broken}\n>   a\n`)).toEqual([failed(4)])
  })

  it("finds one on the second line of a paragraph", () => {
    expect(readFences(`text\n${broken}\n`)).toEqual([failed(5)])
  })

  it("finds one after a line ending that starts inline code", () => {
    expect(readFences("foo `\n```ts sample `\n")).toEqual([failed(6)])
    expect(readFences("foo `\r\n```ts sample `\r\n")).toEqual([failed(7)])
    expect(readFences("> foo `\n> ```ts sample `\n")).toEqual([failed(10)])
    expect(readFences("- foo `\n  ```ts sample `\n")).toEqual([failed(10)])
  })

  it("ends a line at a line ending that ends inline code", () => {
    expect(readFences("foo `\n    ```ts\n`\n")).toEqual([failed(10)])
  })

  it("finds one above a dash underline", () => {
    expect(readFences(`${broken}\n---\n`)).toEqual([failed(0)])
  })

  it("finds one above an equals underline", () => {
    expect(readFences(`${broken}\n===\n`)).toEqual([failed(0)])
  })

  it("finds a ts fence indented too far in a list", () => {
    const page = "1. text\n       ```ts\n       a\n       ```\n"
    expect(readFences(page)).toEqual([failed(15)])
  })

  it("finds a typescript fence of tildes indented too far", () => {
    const page = "1. text\n       ~~~typescript\n       a\n       ~~~\n"
    expect(readFences(page)).toEqual([failed(15)])
  })

  it("finds four backticks, a space and typescript at a line end", () => {
    const page = "1. text\n       ```` typescript\n"
    expect(readFences(page)).toEqual([failed(15)])
  })

  it("finds a whole example written as inline code", () => {
    expect(readFences("```ts sample ```\n")).toEqual([failed(0)])
  })

  it("passes over a line inside inline HTML", () => {
    expect(readFences(`text <!--\n${broken}\n-->\n`)).toEqual([])
  })

  it("passes over a backtick right after the language", () => {
    expect(readFences("```ts``` and more text\n")).toEqual([])
  })

  it("passes over another language that starts with ts", () => {
    expect(readFences("```tsx a`\n")).toEqual([])
  })

  it("passes over a content line of a fence", () => {
    expect(readFences(`~~~md\n${broken}\n~~~\n`)).toEqual([
      fence(0, [word("md", 3)], [line(broken, 6)]),
    ])
  })

  it("passes over fences in HTML and in indented code", () => {
    const page =
      "<!--\n```ts\na\n```\n-->\n\n"
      + "    ```ts\n    a\n    ```\n\n"
      + "```ts\nb\n```\n"
    expect(readFences(page)).toEqual([
      fence(47, [word("ts", 50)], [line("b", 53)]),
    ])
  })
})
