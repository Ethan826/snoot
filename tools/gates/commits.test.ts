import { describe, expect, it } from "vitest"
import { missing } from "./commit-project.ts"
import { messageProblem } from "./commits.ts"

const noPaths: ReadonlyArray<string> = []

const message = (...lines: ReadonlyArray<string>) => `${lines.join("\n")}\n`

describe("the message of a commit", () => {
  it.each([
    "feat: a",
    "fix: a",
    "feat(cli): a",
    "fix!: a",
    "feat(cli)!: a",
    "Feat: a",
    "fixup! feat: a",
    "squash! fix: a",
    "amend! fix: a",
    "feat : a",
    "feat (cli): a",
    " fix: a",
  ])("needs a retrospective line after %j", (subject) => {
    expect(messageProblem(message(subject, "", "Body."), noPaths)).toBe(missing)
    const told = "Retrospective: no failure to report."
    expect(messageProblem(message(subject, "", told), noPaths)).toBeUndefined()
  })

  it.each(["docs: a", "build: a", "feature: a", "fixes a", "a feat: b"])(
    "needs none after %j",
    (subject) => {
      expect(messageProblem(message(subject), noPaths)).toBeUndefined()
    },
  )

  it.each(["src/a.ts", "test/domain/a.test.ts", "tools/gates/a.ts", "src"])(
    "needs a retrospective line after any type if it changes %j",
    (path) => {
      const paths = ["README.md", path]
      expect(messageProblem(message("build: a"), paths)).toBe(missing)
      const told = message("build: a", "", "Retrospective: done.")
      expect(messageProblem(told, paths)).toBeUndefined()
    },
  )

  it.each(["srcs/a.ts", "docs/src/a.ts", "tools.md", "latest/test/a"])(
    "needs none after docs if it changes only %j",
    (path) => {
      expect(messageProblem(message("docs: a"), [path])).toBeUndefined()
    },
  )

  it.each([
    "Retrospective: `readFences` was slow.",
    'Retrospective: "done" was wrong.',
    "Retrospective: (none)",
  ])("counts %j as the line", (line) => {
    const text = message("fix: a", "", line)
    expect(messageProblem(text, noPaths)).toBeUndefined()
  })

  it.each([
    "Retrospective:",
    "Retrospective: ``",
    "Retrospective:   ",
    "Retrospective:done",
    "Retrospective: \u200B",
    "Retrospective: .",
    "# Retrospective: done",
    "The Retrospective: done",
    "retrospective done",
  ])("does not count %j as the line", (line) => {
    expect(messageProblem(message("fix: a", "", line), noPaths)).toBe(missing)
  })

  it("skips comments and blank lines before the subject", () => {
    const text = message("# note", "", "fix: a")
    expect(messageProblem(text, noPaths)).toBe(missing)
  })

  it("refuses an empty message", () => {
    const text = "\n# only a comment\n"
    expect(messageProblem(text, noPaths)).toBe("the message is empty")
  })
})
