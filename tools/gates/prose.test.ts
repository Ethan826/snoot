import { execFileSync, spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { plant, repository, temporaryFolder } from "./planted.ts"
import { lintPage, withoutFences } from "./prose.ts"

const bad = "This is not just a tool, it's a testament to seamless innovation."
const good = "Snoot checks the examples in a comment."

const page = (...lines: ReadonlyArray<string>) => `${lines.join("\n")}\n`

let temporary = temporaryFolder()
beforeEach(() => {
  temporary.remove()
  temporary = temporaryFolder()
})
afterEach(() => temporary.remove())

describe("a copy for the linter", () => {
  it.each([
    ["no code", page("one", "", "two"), page("one", "", "two")],
    [
      "a fence",
      page("a", "```ts", "x", "```", "b"),
      page("a", "", "", "", "b"),
    ],
    [
      "a short fence in a long one",
      page("````md", "```ts", "x", "```", "y", "````", "b"),
      page("", "", "", "", "", "", "b"),
    ],
    [
      "a fence on the line of a list marker",
      page("- ```md", "  x", "  ```", "", "b"),
      page("", "", "", "", "b"),
    ],
    [
      "code that is indented by four spaces",
      page("a", "", "    ````", "", "b"),
      page("a", "", "    ````", "", "b"),
    ],
  ])("keeps every line in its place with %s", (_, text, copy) => {
    expect(withoutFences(text)).toBe(copy)
  })
})

describe("the check of one page", () => {
  const table = page("| a | b |", "| --- | --- |", "| 1 | 2 |")
  const links = page(...Array(40).fill("[REVIEW.md](docs/tasks/REVIEW.md)"))
  it.each([
    ["a plain sentence", page(good)],
    ["a table", table],
    ["links", links],
    ["code in a list", page("- ```md", "  x", "  ```", "", good)],
  ])("accepts %s", (_, text) => {
    expect(lintPage("good.md", text).problems).toEqual([])
  })

  it.each([
    ["alone", page(bad)],
    ["after a fence", page("```", "x", "```", bad)],
    ["after a long fence", page("````", "x", "````", bad, "```", "y", "```")],
    [
      "after a longer closing line",
      page("```", "x", "````", bad, "```", "```"),
    ],
    [
      "after an indented closing line",
      page("```", "x", " ```", bad, "```", "```"),
    ],
    [
      "between fences in a list",
      page("- ````md", "  x", "  ````", "", bad, "", "- ````md", "  ````"),
    ],
    ["after a quoted fence", page("> ````", "> x", "> ````", "", bad)],
    [
      "between lines of indented code",
      page("    ````", "", bad, "", "    ````"),
    ],
  ])("refuses a bad sentence %s", (_, text) => {
    expect(lintPage("bad.md", text).problems).toEqual([
      "the linter has a blocking finding",
    ])
  })

  it.each([
    ["at the end of the page", page(good, "```", "x")],
    ["after a closed one", page("```", "x", "```", good, "```", "y")],
    ["at the end of a quote", page("> ````md", "> x", "", good)],
  ])("refuses a fence that nobody closed %s", (_, text) => {
    expect(lintPage("open.md", text).problems).toEqual([
      "nobody closed a code fence",
    ])
  })

  it("refuses a page with no words, as the linter does", () => {
    expect(lintPage("a.md", "").problems).toEqual([
      "the linter failed with status 2",
    ])
  })

  it("refuses a page of which the linter skips a part", () => {
    // A linter that reads only the first three lines.
    const command = join(temporary.root, "short.py")
    writeFileSync(
      command,
      [
        "import sys",
        "lines = open(sys.argv[1]).read().split('\\n')",
        "for n, line in enumerate(lines[:3], 1):",
        "    if 'testament' in line: print(f'{sys.argv[1]}:{n}:1 BLOCK x')",
      ].join("\n"),
    )
    expect(lintPage("a.md", page("one", "", "two"), command).problems).toEqual([
      "the linter missed 2 of 3 planted sentences",
    ])
  })

  it.each([
    ["misses one sentence", 2, "BLOCK"],
    ["only notes the sentences", 9, "note "],
  ])("refuses a page if the linter %s", (_, last, state) => {
    const command = join(temporary.root, "partial.py")
    writeFileSync(
      command,
      [
        "import sys",
        "lines = open(sys.argv[1]).read().split('\\n')",
        "bad = [n for n, t in enumerate(lines, 1) if 'testament' in t]",
        `for n in bad[:${last}]: print(f'{sys.argv[1]}:{n}:1 ${state} x')`,
      ].join("\n"),
    )
    const missed = state === "BLOCK" ? 1 : 3
    expect(lintPage("a.md", page("one", "", "two"), command).problems).toEqual([
      `the linter missed ${missed} of 3 planted sentences`,
    ])
  })

  it("refuses a page when the linter fails", () => {
    const command = join(temporary.root, "broken.py")
    writeFileSync(command, "import sys\nsys.exit(7)\n")
    expect(lintPage("a.md", page("one"), command).problems).toEqual([
      "the linter failed with status 7",
      "the linter missed 2 of 2 planted sentences",
    ])
  })
})

describe("the check of every page", () => {
  const run = (files: Readonly<Record<string, string>>) => {
    execFileSync("git", ["init", "-q"], { cwd: temporary.root })
    plant(temporary.root, files)
    const check = join(repository, "tools/gates/check-prose.ts")
    const { status, stderr } = spawnSync("node", [check], {
      cwd: temporary.root,
      encoding: "utf8",
    })
    return { status, stderr }
  }

  it("passes when each page is good, and leaves vendored pages out", () => {
    const files = { "VISION.md": good, "tools/lint/a.md": bad }
    expect(run(files)).toEqual({ status: 0, stderr: "" })
  })

  it("names each page that has a problem", () => {
    const files = { "VISION.md": good, "docs/a.md": bad, "b.md": "```\n" }
    expect(run(files)).toEqual({
      status: 1,
      stderr:
        "prose: b.md: nobody closed a code fence\n"
        + "prose: docs/a.md: the linter has a blocking finding\n",
    })
  })

  it("fails when it does not find the pages", () => {
    expect(run({ "a.md": good })).toEqual({
      status: 2,
      stderr: "prose: FAIL: did not find VISION.md\n",
    })
  })
})
