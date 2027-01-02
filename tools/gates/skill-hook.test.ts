import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { damagedLog, editRefusal } from "./skill-log.ts"
import { skillProject } from "./skill-project.ts"

let project = skillProject()
beforeEach(() => {
  project.remove()
  project = skillProject()
})
afterEach(() => project.remove())

const allowed = { status: 0, stderr: "" }
const refused = (path: string, ...missing: ReadonlyArray<string>) => ({
  status: 2,
  stderr: editRefusal(path, missing),
})
const forTests = ["effect-v4", "readable-functional-code", "test-first"]
describe("an edit", () => {
  it("is refused until the skills are open", () => {
    expect(project.edit("test/a.ts", "B\n")).toEqual(
      refused("test/a.ts", ...forTests),
    )
    expect(project.log()).toEqual([])
    project.open(...forTests)
    expect(project.edit("test/a.ts", "B\n")).toEqual(allowed)
    const hashes = ["A\n", "B\n"].map((text) => {
      writeFileSync(join(project.folder, "text"), text)
      return project.git("hash-object", join(project.folder, "text")).trim()
    })
    expect(project.log().slice(-2)).toEqual([
      {
        kind: "editing",
        agent: null,
        id: "t1",
        path: "test/a.ts",
        before: hashes[0],
      },
      { kind: "edited", agent: null, id: "t1", after: hashes[1] },
    ])
  })

  it("is judged by the skills of its own agent", () => {
    project.open(...forTests)
    const file = join(project.root, "test/a.ts")
    expect(project.askToEdit(file, { agent_id: "sub" })).toEqual(
      refused("test/a.ts", ...forTests),
    )
  })

  it("is checked in a folder that does not exist yet", () => {
    expect(project.edit('src/new "é"/a b.ts', "B\n")).toEqual(
      refused(
        'src/new "é"/a b.ts',
        ...forTests,
        "exact-and-total",
        "decision-core-architecture",
      ),
    )
  })

  it("is allowed outside the repository, and in its Git folder", () => {
    const other = skillProject()
    const paths = [
      join(project.folder, "src/a.ts"),
      join(project.root, ".git/src/a.ts"),
      join(other.root, "src/a.ts"),
    ]
    expect(paths.map((path) => project.askToEdit(path))).toEqual(
      paths.map(() => allowed),
    )
    other.remove()
    expect(project.log()).toEqual([])
  })

  it("is allowed without a line in the log for a file with no rule", () => {
    expect(project.edit("docs/a.md", "B\n")).toEqual(allowed)
    expect(project.edit("tools/lint/copy.ts", "B\n")).toEqual(allowed)
    expect(project.log()).toEqual([])
  })

  it("is checked for a file beside the vendored ones", () => {
    expect(project.edit("tools/lint/own.ts", "B\n")).toEqual(
      refused("tools/lint/own.ts", ...forTests, "exact-and-total"),
    )
  })

  it("is checked for a notebook, which has another name for its path", () => {
    expect(
      project.hook("PreToolUse", {
        tool_name: "NotebookEdit",
        tool_use_id: "t1",
        tool_input: { notebook_path: join(project.root, "test/a.ts") },
      }),
    ).toEqual(refused("test/a.ts", ...forTests))
  })

  it("calls a file new until a commit has it", () => {
    project.open(...forTests, "exact-and-total", "decision-core-architecture")
    expect(project.edit("src/a.ts", "A\n")).toEqual(allowed)
    project.hook("SessionStart", { source: "compact" })
    project.open(...forTests, "exact-and-total")
    expect(project.edit("src/a.ts", "B\n")).toEqual(
      refused("src/a.ts", "decision-core-architecture"),
    )
    project.git("add", "src/a.ts")
    project.git("commit", "-q", "-m", "docs: a")
    expect(project.edit("src/a.ts", "B\n")).toEqual(allowed)
  })

  it("is refused if the log is damaged", () => {
    project.open(...forTests)
    writeFileSync(project.logPath(), "{\n", { flag: "a" })
    expect(project.edit("test/a.ts", "B\n")).toEqual({
      status: 2,
      stderr: damagedLog,
    })
    expect(project.edit("docs/a.md", "B\n")).toEqual(allowed)
  })

  it("works while the code of the hook is broken on the disk", () => {
    project.open(...forTests)
    project.write({ "tools/gates/skill-log.ts": "const = broken" })
    expect(project.edit("test/a.ts", "B\n")).toEqual(allowed)
  })

  it("fails if the last commit does not have the code of the hook", () => {
    project.git("rm", "-q", "--cached", "tools/gates/skill-log.ts")
    project.git("commit", "-q", "-m", "docs: without it")
    const { status, stderr } = project.edit("docs/a.md", "B\n")
    expect(status).toBe(1)
    expect(stderr).toContain(
      "\nskills: the last commit does not have the code of this hook. Go back to a commit that has it, or ask the owner.\n",
    )
  })
})
