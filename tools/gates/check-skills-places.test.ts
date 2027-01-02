// Where Git may run the check of a commit: in a worktree without packages,
// while an agent changes the check itself, or in the shell of a person.
import { cpSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { plant } from "./planted.ts"
import { skillProject } from "./skill-project.ts"

let project = skillProject()
beforeEach(() => {
  project.remove()
  project = skillProject()
  project.hook("SessionStart", { source: "startup" })
})
afterEach(() => project.remove())

const args = ["commit", "-q", "-m", "docs: a\n\nRetrospective: none to report."]
const stage = (path: string) => {
  project.write({ [path]: "B\n" })
  project.git("add", "--", path)
}

describe("a commit", () => {
  /**
   * Commits with a copy of the check that can import no package. The files in
   * `broken` replace files of the copy.
   */
  const commitWithoutPackages = (
    session: string | undefined,
    broken: Readonly<Record<string, string>> = {},
  ) => {
    const code = join(project.folder, "gates")
    cpSync("tools/gates", code, { recursive: true })
    plant(code, broken)
    stage("docs/a.md")
    return project.gitAs(session, args, project.root, code)
  }

  it("by a person passes where no packages are installed", () => {
    expect(commitWithoutPackages(undefined)).toEqual({ status: 0, output: "" })
  })

  it("by an agent fails where no packages are installed", () => {
    expect(commitWithoutPackages("s1")).toEqual({
      status: 1,
      output:
        "skills: a commit by an agent needs the installed packages. Run `bun run setup` in this worktree, and commit again.\n",
    })
  })

  it("by a person passes while an agent has broken a file of the check", () => {
    const broken = { "skill-hook.ts": "const = broken\n" }
    expect(commitWithoutPackages(undefined, broken)).toEqual({
      status: 0,
      output: "",
    })
  })

  it("by an agent fails while a file of the check is broken", () => {
    const broken = { "owner-questions.ts": "const = broken\n" }
    const { status, output } = commitWithoutPackages("s1", broken)
    expect(status).toBe(1)
    expect(output).toContain("SyntaxError")
  })

  it("passes as one by a person if the name of the session is empty", () => {
    stage("test/a.ts")
    expect(project.gitAs("", args)).toEqual({
      status: 0,
      output: "",
    })
  })
})
