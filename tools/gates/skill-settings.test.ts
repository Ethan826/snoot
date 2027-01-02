// The settings of Claude Code must start the hook of the skills check. A test
// cannot show that Claude Code refuses an edit when the hook fails, so this one
// checks the setting that makes it do so. The hooks of Git must run the commands
// that the other tests run. No test here sees whether `core.hooksPath` points to
// .githooks, which `bun run setup` sets in each clone.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { expect, it } from "vitest"
import { gitHooks, hookCommand } from "./skill-project.ts"

const settings: unknown = JSON.parse(
  readFileSync(".claude/settings.json", "utf8"),
)

const hook = { type: "command", command: hookCommand, timeout: 60 }
const edits = "Edit|Write|NotebookEdit"

it("starts the hook at each event, and blocks an edit if it fails", () => {
  expect(settings).toEqual({
    hooks: {
      SessionStart: [{ hooks: [hook] }],
      PostCompact: [{ hooks: [hook] }],
      UserPromptExpansion: [{ hooks: [hook] }],
      PreToolUse: [
        { matcher: edits, hooks: [{ ...hook, onFailure: "block" }] },
      ],
      PostToolUse: [{ matcher: `Skill|Read|${edits}`, hooks: [hook] }],
      PostToolBatch: [{ hooks: [hook] }],
    },
  })
})

const hooksFolder = ".githooks"

/** A hook of Git without its comments, and whether Git can run it. */
const gitHook = (name: string) => {
  const path = join(hooksFolder, name)
  const [first, ...rest] = readFileSync(path, "utf8").trimEnd().split("\n")
  return {
    first,
    command: rest.filter((line) => !line.startsWith("#")).join("\n"),
    isExecutable: (statSync(path).mode & 0o111) === 0o111,
  }
}

it("starts the check in the hooks of Git", () => {
  const expected = {
    ...gitHooks,
    "pre-commit": "exec node tools/gates/check-reviews.ts --quiet",
  }
  const names = readdirSync(hooksFolder)
  expect(
    Object.fromEntries(names.map((name) => [name, gitHook(name)])),
  ).toEqual(
    Object.fromEntries(
      Object.entries(expected).map(([name, command]) => [
        name,
        { first: "#!/bin/sh", command, isExecutable: true },
      ]),
    ),
  )
})
