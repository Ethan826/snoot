import { describe, expect, it } from "@effect/vitest"
import { readFences } from "../../src/format/markdown-fences.ts"
import { fence, line, unclosed, word } from "../domain/readings.ts"

// Every offset here was counted by hand from the page beside it.
describe("readFences, positions and content lines", () => {
  it("counts an emoji as two units, and CRLF as two", () => {
    expect(readFences("😀\n```ts\n😀a\nb\n```\n")).toEqual([
      fence(3, [word("ts", 6)], [line("😀a", 9), line("b", 13)]),
    ])
    expect(readFences("😀\r\n```ts\r\n😀a\r\nb\r\n```\r\n")).toEqual([
      fence(4, [word("ts", 7)], [line("😀a", 11), line("b", 16)]),
    ])
  })

  it("splits lines at a lone CR", () => {
    expect(readFences("x\r```ts\ra\r```\r")).toEqual([
      fence(2, [word("ts", 5)], [line("a", 8)]),
    ])
  })

  it("counts a byte order mark as one unit", () => {
    expect(readFences("\u{FEFF}```ts\na\n```\n")).toEqual([
      fence(1, [word("ts", 4)], [line("a", 7)]),
    ])
  })

  it("keeps a blank line, at the offset of its line ending", () => {
    const lines = [line("a", 6), line("", 8), line("b", 9)]
    expect(readFences("```ts\na\n\nb\n```\n")).toEqual([
      fence(0, [word("ts", 3)], lines),
    ])
  })

  it("closes four backticks only with four", () => {
    expect(readFences("````ts\n```\n````\n")).toEqual([
      fence(0, [word("ts", 4)], [line("```", 7)]),
    ])
  })

  it("finds a fence on a list marker and one later in the item", () => {
    const page = "- ```ts\n  a\n  ```\n\n- x\n\n  ```ts\n  b\n  ```\n"
    expect(readFences(page)).toEqual([
      fence(2, [word("ts", 5)], [line("a", 10)]),
      fence(26, [word("ts", 29)], [line("b", 34)]),
    ])
  })

  it("finds fences in a nested list and in a quote", () => {
    const page =
      "1. x\n   - y\n\n     ```ts\n     a\n     ```\n"
      + "\n<!-- -->\n\n"
      + "> ```ts\n> a\n>\n> b\n> ```\n"
    const quoteLines = [line("a", 61), line("", 64), line("b", 67)]
    expect(readFences(page)).toEqual([
      fence(18, [word("ts", 21)], [line("a", 29)]),
      fence(53, [word("ts", 56)], quoteLines),
    ])
  })

  it("records the two spaces left from a tab", () => {
    expect(readFences("  ```ts\n\tx\n  ```\n")).toEqual([
      fence(2, [word("ts", 5)], [line("x", 9, 2)]),
    ])
  })

  it("counts spaces only for the first of two tabs", () => {
    expect(readFences("  ```ts\n\t\ty\n  ```\n")).toEqual([
      fence(2, [word("ts", 5)], [line("\ty", 9, 2)]),
    ])
  })

  it("records the two spaces of a line that is only a tab", () => {
    expect(readFences("  ```ts\n\t\n  x\n  ```\n")).toEqual([
      fence(2, [word("ts", 5)], [line("", 9, 2), line("x", 12)]),
    ])
  })

  it("gives no lines to a fence never closed that ends in a tab", () => {
    expect(readFences("  ```ts\n\t")).toEqual([unclosed(2, [word("ts", 5)])])
  })

  it("gives no lines to a fence never closed that ends in spaces", () => {
    expect(readFences("  ```ts\n  a\n     ")).toEqual([
      unclosed(2, [word("ts", 5)]),
    ])
    expect(readFences("  ```ts\n  a\n  ")).toEqual([
      unclosed(2, [word("ts", 5)]),
    ])
  })

  it("gives no lines to a fence never closed in a quote", () => {
    expect(readFences("> ```ts\n> a\n>\n\nx\n")).toEqual([
      unclosed(2, [word("ts", 5)]),
    ])
  })

  it("gives no lines to a fence never closed in a list", () => {
    expect(readFences("- ```ts\n  a\n\nx\n")).toEqual([
      unclosed(2, [word("ts", 5)]),
    ])
  })

  it("keeps a blank line with no indentation in a closed list fence", () => {
    expect(readFences("- ```ts\n  a\n\n  ```\n")).toEqual([
      fence(2, [word("ts", 5)], [line("a", 10), line("", 12)]),
    ])
  })

  it("keeps a NUL as it is", () => {
    expect(readFences("```ts\na\0b\n```\n")).toEqual([
      fence(0, [word("ts", 3)], [line("a\0b", 6)]),
    ])
  })

  it("ends a fence where its quote ends", () => {
    expect(readFences("> ```ts\n> a\n\n```js\nb\n```\n")).toEqual([
      unclosed(2, [word("ts", 5)]),
      fence(13, [word("js", 16)], [line("b", 19)]),
    ])
  })

  it("closes at a closing line with no line ending", () => {
    expect(readFences("```ts\na\n```")).toEqual([
      fence(0, [word("ts", 3)], [line("a", 6)]),
    ])
  })

  it("does not close an opening line at the end of the page", () => {
    expect(readFences("```ts")).toEqual([unclosed(0, [word("ts", 3)])])
  })

  it("closes backticks only with backticks and no word", () => {
    expect(readFences("```ts\n~~~\n``` x\n```\n")).toEqual([
      fence(0, [word("ts", 3)], [line("~~~", 6), line("``` x", 10)]),
    ])
  })
})
