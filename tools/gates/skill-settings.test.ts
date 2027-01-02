// The settings of Claude Code must start the hook of the skills check. A test
// cannot show that Claude Code refuses an edit when the hook fails, so this one
// checks the setting that makes it do so.
import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { hookCommand } from "./skill-project.ts"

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
