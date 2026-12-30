import { describe, expect, it } from "@effect/vitest"
import { readFences } from "../../src/format/markdown-fences.ts"
import { failed, fence, line, unclosed, word } from "../domain/readings.ts"

/** The starts of the blocks that end at a mark of their own. */
const endedStarts = [
  "<pre>",
  "<script>",
  "<style>",
  "<textarea>",
  "<!--",
  "<?",
  "<![CDATA[",
  "<!X",
  '<PRE class="x">',
]

describe("readFences, an example in an HTML block", () => {
  it("refuses an opening line right after <details>", () => {
    expect(readFences("<details>\n```ts\na\n```\n")).toEqual([failed(10)])
    const quoted = "> <details>\n> ```ts\n> a\n> ```\n"
    expect(readFences(quoted)).toEqual([failed(14)])
    const listed = "- <details>\n  ```ts\n  a\n  ```\n"
    expect(readFences(listed)).toEqual([failed(14)])
  })

  it("reads a fence after a blank line as a fence", () => {
    const page = "<details>\n\n```ts\na\n```\n"
    expect(readFences(page)).toEqual([
      fence(11, [word("ts", 14)], [line("a", 17)]),
    ])
    const quoted = "> <details>\n>\n> ```ts\n> a\n> ```\n"
    expect(readFences(quoted)).toEqual([
      fence(16, [word("ts", 19)], [line("a", 24)]),
    ])
    const listed = "- <details>\n\n  ```ts\n  a\n  ```\n"
    expect(readFences(listed)).toEqual([
      fence(15, [word("ts", 18)], [line("a", 23)]),
    ])
  })

  it("refuses the opening line of a fence with a blank line in it", () => {
    const page = "<details>\n```ts\na\n\nb\n```\n"
    expect(readFences(page)).toEqual([failed(10), unclosed(21, [])])
  })

  it("leaves out a line in a comment", () => {
    expect(readFences("<!--\n```ts\na\n```\n-->\n")).toEqual([])
    const inDiv = "<div>\n<!--\n```ts\na\n```\n-->\n</div>\n"
    expect(readFences(inDiv)).toEqual([])
  })

  it("refuses a line after the comment ends", () => {
    const page = "<div>\n<!--\n```ts\n-->\n```ts\na\n```\n</div>\n"
    expect(readFences(page)).toEqual([failed(21)])
  })

  it("looks for the end of a comment in the quote only", () => {
    expect(readFences("> <!--\n> ```ts\n> a\n\n-->\n")).toEqual([failed(9)])
  })

  it("looks for the end of a comment in <div> before a blank line", () => {
    expect(readFences("<div>\n<!--\n```ts\n\n-->\n")).toEqual([failed(11)])
  })

  it("refuses every example after a comment that never ends", () => {
    const page = "<!--\n\n```ts\na\n```\n\n```ts\nb\n```\n"
    expect(readFences(page)).toEqual([failed(6), failed(19)])
  })

  it.each(endedStarts)("leaves out a line in %s with its end", (start) => {
    const ends: Record<string, string> = {
      "<pre>": "</pre>",
      "<script>": "</script>",
      "<style>": "</style>",
      "<textarea>": "</textarea>",
      "<!--": "-->",
      "<?": "?>",
      "<![CDATA[": "]]>",
      "<!X": ">",
      '<PRE class="x">': "</PRE>",
    }
    const end = ends[start] ?? ""
    expect(readFences(`${start}\n\`\`\`ts\na\n${end}\n`)).toEqual([])
  })

  it("lets any of the four tags end a block of another", () => {
    expect(readFences("<pre>\n```ts\na\n</script>\n")).toEqual([])
  })

  it.each(endedStarts)("refuses each line in %s with no end", (start) => {
    const page = `${start}\n\`\`\`ts\n\n\`\`\`ts\nb\n\`\`\`\n`
    const first = start.length + 1
    expect(readFences(page)).toEqual([failed(first), failed(first + 7)])
  })

  it("refuses a line in <pre> inside <div>", () => {
    expect(readFences("<div>\n<pre>\n```ts\n</pre>\n")).toEqual([failed(12)])
  })

  it("refuses a line after </pre>", () => {
    expect(readFences("</pre>\n```ts\na\n```\n")).toEqual([failed(7)])
    // A closing tag starts no block of the kind of <pre>, so a </pre> at the
    // end of the block does not hide the line either.
    expect(readFences("</pre>\n```ts\na\n</pre>\n")).toEqual([failed(7)])
  })

  it("compares the whole name of the tag", () => {
    const preview = "<preview>\n```ts\na\n```\n</pre>\n"
    expect(readFences(preview)).toEqual([failed(10)])
    const style = "<style-guide>\n```ts\na\n```\n</style>\n"
    expect(readFences(style)).toEqual([failed(14)])
  })
})
