// Runs the prose linter over one page, and checks that it read all of it.
//
// The linter finds the end of a code fence only in simple cases, and then
// skips text that is not code. So it gets a copy with a blank line in place
// of each line of a fence, where micromark finds the fences. To show that it
// read the page, it also gets a copy with a bad sentence at each blank line
// outside a fence, and it must report every one of them.
//
// Blind spots: passing is not a prose review, because the linter finds only
// fixed phrases. The code inside a fence is never read, also when it is
// Markdown, and nor is a sentence on the line that opens or closes a fence.
// Text that the linter skips inside one paragraph, such as inline code, does
// not show. By its own rules, the linter does not refuse a phrase in quotation
// marks or in a block quote, and it skips front matter. This check does not
// report a phrase in the title of a link.
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { parse, postprocess, preprocess } from "micromark"

const badSentence =
  "This is not just a tool, it's a testament to seamless innovation."

const linter = resolve(
  import.meta.dirname,
  "../../.claude/skills/humanized-prose-review/scripts/tell_lint.py",
)

interface Fences {
  /** The number of each line of each fence, from 1. */
  readonly lines: ReadonlySet<number>
  readonly hasOpenFence: boolean
}

const readFenceLines = (page: string): Fences => {
  const chunks = preprocess()(page, undefined, true)
  const events = postprocess(parse().document().write(chunks))
  const lines = new Set<number>()
  let hasOpenFence = false
  let marks = 0
  events.forEach(([kind, { type, start, end }]) => {
    if (kind === "enter" && type === "codeFenced") marks = 0
    if (kind === "enter" && type === "codeFencedFence") marks += 1
    if (kind === "exit" && type === "codeFenced") {
      for (let line = start.line; line <= end.line; line += 1) lines.add(line)
      if (marks < 2) hasOpenFence = true
    }
  })
  return { lines, hasOpenFence }
}

const blankFences = (page: string, { lines }: Fences) =>
  page.split("\n").map((text, index) => (lines.has(index + 1) ? "" : text))

/** The page with a blank line in place of each line of a code fence. */
export const withoutFences = (page: string): string =>
  blankFences(page, readFenceLines(page)).join("\n")

/** A copy with a bad sentence at each blank line, and where each one is. */
const plantSentences = (page: string) => {
  const fences = readFenceLines(page)
  const planted: Array<number> = []
  const lines = [...blankFences(page, fences), ""].flatMap((text, index) =>
    text.trim() === "" && !fences.lines.has(index + 1)
      ? ["", badSentence, ""]
      : [text],
  )
  lines.forEach((text, index) => {
    if (text === badSentence) planted.push(index + 1)
  })
  return { text: lines.join("\n"), planted }
}

const runLinter = (command: string, path: string, text: string) => {
  const folder = mkdtempSync(join(tmpdir(), "snoot-prose-"))
  try {
    const copy = join(folder, "page.md")
    writeFileSync(copy, text)
    const run = spawnSync("python3", [command, copy], { encoding: "utf8" })
    const output = `${run.stdout}${run.stderr}`.replaceAll(copy, path)
    return { status: run.status, output }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

/** The number of each line with a blocking finding. */
const blockedLines = (path: string, output: string) =>
  new Set(
    output
      .split("\n")
      .filter((line) => line.startsWith(`${path}:`))
      .flatMap((line) => {
        const found = /^:(\d+):\d+ BLOCK /.exec(line.slice(path.length))
        return found === null ? [] : [Number(found[1])]
      }),
  )

const lintProblems = (status: number | null) => {
  if (status === 0) return []
  return status === 1
    ? ["the linter has a blocking finding"]
    : [`the linter failed with status ${status}`]
}

/** Lints a page. Gives the output of the linter and every problem. */
export const lintPage = (path: string, page: string, command = linter) => {
  if (readFenceLines(page).hasOpenFence) {
    return { output: "", problems: ["nobody closed a code fence"] }
  }
  const { status, output } = runLinter(command, path, withoutFences(page))
  const { text, planted } = plantSentences(page)
  const blocked = blockedLines(path, runLinter(command, path, text).output)
  const missed = planted.filter((line) => !blocked.has(line)).length
  const reading =
    missed === 0
      ? []
      : [`the linter missed ${missed} of ${planted.length} planted sentences`]
  return { output, problems: [...lintProblems(status), ...reading] }
}
