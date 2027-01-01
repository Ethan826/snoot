import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { ownFiles } from "./files.ts"
import { plant, temporaryFolder } from "./planted.ts"

const { root, remove } = temporaryFolder()
afterAll(remove)

it("lists tracked and new files, and no deleted, ignored or vendored ones", () => {
  const git = (...args: ReadonlyArray<string>) =>
    execFileSync("git", args, { cwd: root })
  git("init", "-q")
  const staged = { "tracked.md": "a", "deleted.md": "a", ".gitignore": "x\n" }
  plant(root, staged)
  git("add", "--all")
  rmSync(join(root, "deleted.md"))
  plant(root, {
    "docs/new.md": "a",
    x: "a",
    ".claude/skills/a.md": "a",
    "tools/lint/a.md": "a",
    "tools/tsdoc/a.md": "a",
    "tools/lint.md": "a",
  })
  expect([...ownFiles(root)].sort()).toEqual([
    ".gitignore",
    "docs/new.md",
    "tools/lint.md",
    "tracked.md",
  ])
})
