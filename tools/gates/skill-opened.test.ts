import { spawn } from "node:child_process"
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { hookCommand, skillProject, skillText } from "./skill-project.ts"

let project = skillProject()
beforeEach(() => {
  project.remove()
  project = skillProject()
})
afterEach(() => project.remove())

const allowed = { status: 0, stderr: "" }
const skillFile = (top: string, name = "test-first") =>
  join(top, `.claude/skills/${name}/SKILL.md`)
const openedTestFirst = { kind: "opened", agent: null, skill: "test-first" }

describe("the log of a session", () => {
  it.each(["startup", "clear", "compact"])("starts anew at %s", (source) => {
    expect(project.hook("SessionStart", { source })).toEqual(allowed)
    expect(project.log()).toEqual([
      { kind: "started", agent: null },
      { kind: "reset", agent: null },
    ])
  })

  it.each(["resume", "fork"])("keeps the skills at a %s", (source) => {
    expect(project.hook("SessionStart", { source })).toEqual(allowed)
    expect(project.log()).toEqual([{ kind: "started", agent: null }])
  })

  it("has the compaction of the agent that Claude Code names", () => {
    project.hook("PostCompact", { trigger: "auto", agent_id: "sub" })
    project.hook("PostCompact", { trigger: "auto" })
    expect(project.log()).toEqual([
      { kind: "reset", agent: "sub" },
      { kind: "reset", agent: null },
    ])
  })

  it("has whole lines when two sets of hooks write at once", async () => {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: project.root }
    const batch = (agent: number) =>
      new Promise<number | null>((resolve) => {
        const child = spawn("sh", ["-c", hookCommand], { env })
        child.on("close", resolve)
        child.stdin.end(
          JSON.stringify({
            session_id: "s1",
            hook_event_name: "PostToolBatch",
            agent_id: String(agent),
          }),
        )
      })
    const agents = Array.from({ length: 20 }, (_, index) => index)
    expect(new Set(await Promise.all(agents.map(batch)))).toEqual(new Set([0]))
    const names = project.log().map(({ agent }) => Number(agent))
    expect(names.sort((a, b) => a - b)).toEqual(agents)
  })
})

describe("an opened skill", () => {
  it("is a whole file that the agent read", () => {
    const { root } = project
    expect(project.read(skillFile(root), { agent_id: "sub" })).toEqual(allowed)
    expect(project.log()).toEqual([{ ...openedTestFirst, agent: "sub" }])
  })

  it.each([
    { numLines: 2, startLine: 1, totalLines: 4 },
    { numLines: 3, startLine: 2, totalLines: 4 },
  ])("is not a part of a file, %o", (file) => {
    const response = { tool_response: { type: "text", file } }
    expect(project.read(skillFile(project.root), response)).toEqual(allowed)
    expect(project.log()).toEqual([])
  })

  it("is a file that the agent read through a link", () => {
    mkdirSync(join(project.root, ".agents"))
    symlinkSync("../.claude/skills", join(project.root, ".agents/skills"))
    project.read(join(project.root, ".agents/skills/test-first/SKILL.md"))
    expect(project.log()).toEqual([openedTestFirst])
  })

  it("is a file of another worktree of the repository", () => {
    const other = join(project.folder, "other")
    project.git("worktree", "add", "-q", other)
    project.read(skillFile(other))
    expect(project.log()).toEqual([openedTestFirst])
  })

  it("is not a file of another repository or of the home folder", () => {
    const other = skillProject()
    project.read(skillFile(other.root))
    other.remove()
    mkdirSync(join(project.home, ".claude/skills/test-first"), {
      recursive: true,
    })
    writeFileSync(skillFile(project.home), skillText("test-first"))
    project.read(skillFile(project.home))
    expect(project.log()).toEqual([])
  })

  const byTool = (success = true) =>
    project.hook("PostToolUse", {
      tool_name: "Skill",
      tool_input: { skill: "test-first" },
      tool_response: { success, commandName: "test-first" },
    })
  const byCommand = () =>
    project.hook("UserPromptExpansion", { command_name: "test-first" })
  const personalCopy = (text: string) => {
    mkdirSync(join(project.home, ".claude/skills/test-first"), {
      recursive: true,
    })
    writeFileSync(skillFile(project.home), text)
  }

  it("is one that the Skill tool loaded", () => {
    expect(byTool()).toEqual(allowed)
    personalCopy(skillText("test-first"))
    byTool()
    expect(project.log()).toEqual([openedTestFirst, openedTestFirst])
  })

  it("is not one that the Skill tool failed to load", () => {
    byTool(false)
    expect(project.log()).toEqual([])
  })

  it("is not a personal copy with another text", () => {
    personalCopy("other\n")
    byTool()
    byCommand()
    expect(project.log()).toEqual([])
  })

  it("is one that the user loaded, which counts at once", () => {
    expect(byCommand()).toEqual(allowed)
    expect(project.log()).toEqual([
      openedTestFirst,
      { kind: "batch", agent: null },
    ])
  })

  it("is not a command that is no skill of this repository", () => {
    const names = ["clear", "../../x", "humanizer:humanizer"]
    names.forEach((command_name) =>
      expect(project.hook("UserPromptExpansion", { command_name })).toEqual(
        allowed,
      ),
    )
    expect(project.log()).toEqual([])
  })
})
