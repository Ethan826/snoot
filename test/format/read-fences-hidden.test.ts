import { describe, expect, it } from "@effect/vitest"
import { readFences } from "../../src/format/markdown-fences.ts"
import { fence, line, word } from "../domain/readings.ts"

describe("readFences, an example lost in a fence nobody closed", () => {
  it("records the opening line of the example, with LF and CRLF", () => {
    const lf = "```js\na\n\n```ts\nb\n```\n"
    const lfLines = [line("a", 6), line("", 8), line("```ts", 9), line("b", 15)]
    expect(readFences(lf)).toEqual([fence(0, [word("js", 3)], lfLines, [9])])
    const crlf = "```js\r\na\r\n\r\n```ts\r\nb\r\n```\r\n"
    const crlfLines = [
      line("a", 7),
      line("", 10),
      line("```ts", 12),
      line("b", 19),
    ]
    expect(readFences(crlf)).toEqual([
      fence(0, [word("js", 3)], crlfLines, [12]),
    ])
  })

  it("counts a byte order mark, and splits at a lone CR", () => {
    const marked = "\u{FEFF}```js\na\n\n```ts\nb\n```\n"
    const markedLines = [
      line("a", 7),
      line("", 9),
      line("```ts", 10),
      line("b", 16),
    ]
    expect(readFences(marked)).toEqual([
      fence(1, [word("js", 4)], markedLines, [10]),
    ])
    const cr = "```js\ra\r\r```ts\rb\r```\r"
    const crLines = [line("a", 6), line("", 8), line("```ts", 9), line("b", 15)]
    expect(readFences(cr)).toEqual([fence(0, [word("js", 3)], crLines, [9])])
  })

  it("records it in a ts fence too", () => {
    const page = "```ts\na\n\n```ts\nb\n```\n"
    const lines = [line("a", 6), line("", 8), line("```ts", 9), line("b", 15)]
    expect(readFences(page)).toEqual([fence(0, [word("ts", 3)], lines, [9])])
  })

  it("records every hidden opening line of one fence", () => {
    const page = "```js\n```ts\na\n```typescript\nb\n```\n"
    const lines = [
      line("```ts", 6),
      line("a", 12),
      line("```typescript", 14),
      line("b", 28),
    ]
    expect(readFences(page)).toEqual([
      fence(0, [word("js", 3)], lines, [6, 14]),
    ])
  })

  it("finds one after a list marker", () => {
    const page = "```js\na\n\n- ```ts\n  b\n  ```\n"
    const lines = [
      line("a", 6),
      line("", 8),
      line("- ```ts", 9),
      line("  b", 17),
    ]
    expect(readFences(page)).toEqual([fence(0, [word("js", 3)], lines, [11])])
  })
})

describe("readFences, the marks of a hidden opening line", () => {
  it("leaves out a line of fewer backticks than the fence", () => {
    const page = "````md\n```ts\na\n````\n"
    const lines = [line("```ts", 7), line("a", 13)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 4)], lines)])
  })

  it("records a line of more backticks than the fence", () => {
    const page = "```md\n````ts\na\n```\n"
    const lines = [line("````ts", 6), line("a", 13)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines, [6])])
  })

  it("leaves out a line of the other character", () => {
    const tildes = "~~~md\n```ts\na\n~~~\n"
    const tildeLines = [line("```ts", 6), line("a", 12)]
    expect(readFences(tildes)).toEqual([fence(0, [word("md", 3)], tildeLines)])
    const backticks = "```md\n~~~ts\na\n```\n"
    const backtickLines = [line("~~~ts", 6), line("a", 12)]
    expect(readFences(backticks)).toEqual([
      fence(0, [word("md", 3)], backtickLines),
    ])
  })

  it("records a line of tildes with a backtick later in it", () => {
    const page = "~~~md\n~~~typescript a`b\nc\n~~~\n"
    const lines = [line("~~~typescript a`b", 6), line("c", 24)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines, [6])])
  })

  it("leaves out a line of backticks with a backtick later in it", () => {
    const page = "```md\n```ts sample ```\n```\n"
    const lines = [line("```ts sample ```", 6)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines)])
  })

  it("leaves out a line that opens a tsx fence", () => {
    const page = "```md\n```tsx\na\n```\n"
    const lines = [line("```tsx", 6), line("a", 13)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines)])
  })
})

describe("readFences, a later line that closes the inner example", () => {
  it("keeps a documentation comment with a whole example", () => {
    const whole = "```ts\n/**\n * ```ts\n * add(1, 2)\n * ```\n */\n```\n"
    const wholeLines = [
      line("/**", 6),
      line(" * ```ts", 10),
      line(" * add(1, 2)", 19),
      line(" * ```", 32),
      line(" */", 39),
    ]
    expect(readFences(whole)).toEqual([fence(0, [word("ts", 3)], wholeLines)])
    const open = "```ts\n/**\n * ```ts\n * add(1, 2)\n */\n```\n"
    const openLines = [
      line("/**", 6),
      line(" * ```ts", 10),
      line(" * add(1, 2)", 19),
      line(" */", 32),
    ]
    expect(readFences(open)).toEqual([
      fence(0, [word("ts", 3)], openLines, [13]),
    ])
  })

  it.each([
    ["a quote", "> ```ts", "> a", "> ```", 8],
    ["a list after 10.", "10. ```ts", "    a", "    ```", 10],
    ["four spaces", "    ```ts", "    a", "    ```", 10],
  ])("closes an example in %s", (_, opener, content, closer, offset) => {
    const head = `\`\`\`md\n${opener}\n${content}\n`
    const second = 7 + opener.length
    const third = second + 1 + content.length
    const md = [word("md", 3)]
    const lines = [line(opener, 6), line(content, second)]
    const wholeLines = [...lines, line(closer, third)]
    const whole = `${head}${closer}\n\`\`\`\n`
    expect(readFences(whole)).toEqual([fence(0, md, wholeLines)])
    const open = `${head}\`\`\`\n`
    expect(readFences(open)).toEqual([fence(0, md, lines, [offset])])
  })

  it("takes none of three near lines for the closing line", () => {
    const page = "```js\n```ts\na\n``\n~~~\n``` x\n```\n"
    const lines = [
      line("```ts", 6),
      line("a", 12),
      line("``", 14),
      line("~~~", 17),
      line("``` x", 21),
    ]
    expect(readFences(page)).toEqual([fence(0, [word("js", 3)], lines, [6])])
  })

  it("needs as many backticks as the opening line has", () => {
    const page = "```md\n> ````ts\n> a\n> ```\n```\n"
    const lines = [line("> ````ts", 6), line("> a", 15), line("> ```", 19)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines, [8])])
  })

  it("needs as many tildes as the opening line has", () => {
    const page = "~~~md\n> ~~~~ts\n> a\n> ~~~\n~~~\n"
    const lines = [line("> ~~~~ts", 6), line("> a", 15), line("> ~~~", 19)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines, [8])])
  })

  it("needs the text before the marks to match", () => {
    const page = "```md\n> ```ts\n> a\n- ```\n```\n"
    const lines = [line("> ```ts", 6), line("> a", 14), line("- ```", 18)]
    expect(readFences(page)).toEqual([fence(0, [word("md", 3)], lines, [8])])
  })
})
