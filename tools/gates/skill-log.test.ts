import { describe, expect, it } from "vitest"
import { editRefusal, missingSkills, openSkills } from "./skill-log.ts"
import { parseLog, requiredSkills, type SkillEvent } from "./skill-log.ts"

// A second copy of the table in docs/tasks/skills-check.md.
const typescript = ["effect-v4", "readable-functional-code", "test-first"]
const withTypes = [...typescript, "exact-and-total"]
const endings = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"]
const checkFiles = [
  ".githooks/commit-msg",
  ".github/workflows/check.yml",
  "tools/gates/recursion.sh",
  "eslint.config.js",
  "eslint.layers.json",
  "tsconfig.json",
  "tsconfig.core.json",
  "vitest.config.ts",
  "package.json",
  ".claude/settings.json",
]

describe("requiredSkills", () => {
  it.each(endings)("gives the skills of code that ends in %s", (ending) => {
    expect(requiredSkills(`src/domain/a${ending}`, false)).toEqual(withTypes)
    expect(requiredSkills(`src/domain/a${ending}`, true)).toEqual([
      ...withTypes,
      "decision-core-architecture",
    ])
    expect(requiredSkills(`tools/a${ending}`, true)).toEqual(withTypes)
    expect(requiredSkills(`test/a${ending}`, true)).toEqual(typescript)
  })

  it.each(checkFiles)("wants gate-integrity for %s", (path) => {
    expect(requiredSkills(path, false)).toEqual(["gate-integrity"])
  })

  it("adds up the rows for code that is a check", () => {
    expect(requiredSkills("tools/gates/a.ts", false)).toEqual([
      ...withTypes,
      "gate-integrity",
    ])
  })

  it.each([
    "src/a.md",
    "docs/a.ts",
    "srcs/a.ts",
    "docs/package.json",
    "src/a.tsx",
  ])("wants nothing for %s", (path) => {
    expect(requiredSkills(path, true)).toEqual([])
  })
})

const opened = (agent: string | null, skill: string): SkillEvent => ({
  kind: "opened",
  agent,
  skill,
})
const batch = (agent: string | null): SkillEvent => ({ kind: "batch", agent })
const reset = (agent: string | null): SkillEvent => ({ kind: "reset", agent })

describe("openSkills", () => {
  it("counts a skill after the next group of calls", () => {
    const events = [opened(null, "a")]
    expect([...openSkills(events, null)]).toEqual([])
    expect([...openSkills([...events, batch(null)], null)]).toEqual(["a"])
  })

  it("keeps a skill open through later groups of calls", () => {
    const events = [opened(null, "a"), batch(null), opened(null, "b")]
    expect([...openSkills([...events, batch(null)], null)]).toEqual(["a", "b"])
  })

  it("does not count a skill after the group of another agent", () => {
    const events = [opened(null, "a"), batch("sub")]
    expect([...openSkills(events, null)]).toEqual([])
  })

  it("closes the skills of the agent that a reset names, and no others", () => {
    const both = [opened(null, "a"), batch(null), opened("sub", "b")]
    const events = [...both, batch("sub")]
    const subReset = [...events, reset("sub")]
    expect([...openSkills(subReset, null)]).toEqual(["a"])
    expect([...openSkills(subReset, "sub")]).toEqual([])
    const mainReset = [...events, reset(null)]
    expect([...openSkills(mainReset, null)]).toEqual([])
    expect([...openSkills(mainReset, "sub")]).toEqual(["b"])
  })

  it("forgets a skill that was opened right before a reset", () => {
    const events = [opened(null, "a"), reset(null), batch(null)]
    expect([...openSkills(events, null)]).toEqual([])
  })
})

describe("missingSkills", () => {
  it("gives the required skills that the agent does not have open", () => {
    const events = [opened(null, "effect-v4"), batch(null)]
    expect(missingSkills(events, null, "test/a.ts", false)).toEqual([
      "readable-functional-code",
      "test-first",
    ])
    expect(missingSkills(events, "sub", "test/a.ts", false)).toEqual(typescript)
  })
})

describe("editRefusal", () => {
  it("lists the file of each missing skill", () => {
    expect(editRefusal("src/domain/a.ts", ["effect-v4", "test-first"])).toBe(
      "skills: src/domain/a.ts needs skills that you have not opened. Read each whole file, then edit in your next message:\n"
        + "  .claude/skills/effect-v4/SKILL.md\n"
        + "  .claude/skills/test-first/SKILL.md\n",
    )
  })
})

describe("parseLog", () => {
  const events: ReadonlyArray<SkillEvent> = [
    { kind: "started", agent: null },
    reset(null),
    opened("sub", "a"),
    batch("sub"),
    { kind: "editing", agent: null, id: "1", path: "test/a.ts", before: null },
    { kind: "editing", agent: null, id: "2", path: "test/b.ts", before: "c" },
    { kind: "edited", agent: null, id: "1", after: "d" },
    { kind: "committed", agent: null },
  ]
  const lines = events.map((event) => `${JSON.stringify(event)}\n`)

  it("reads each kind of event", () => {
    expect(parseLog(lines.join(""))).toEqual(events)
    expect(parseLog("")).toEqual([])
  })

  it.each([
    ["a line that was cut off", '{"kind":"bat'],
    ["a last line with no end", '{"kind":"batch","agent":null}'],
    ["an empty line", "\n"],
    ["a value that is no object", "null\n"],
    ["a list", "[]\n"],
    ["an unknown kind", '{"kind":"other","agent":null}\n'],
    ["a missing agent", '{"kind":"batch"}\n'],
    ["an agent that is a number", '{"kind":"batch","agent":1}\n'],
    ["a missing skill", '{"kind":"opened","agent":null}\n'],
    [
      "a missing path",
      '{"kind":"editing","agent":null,"id":"1","before":""}\n',
    ],
    ["a missing hash", '{"kind":"edited","agent":null,"id":"1"}\n'],
    [
      "a missing earlier hash",
      '{"kind":"editing","agent":null,"id":"1","path":"a"}\n',
    ],
  ])("refuses %s", (_name, line) => {
    expect(parseLog(`${lines.join("")}${line}`)).toBeUndefined()
  })
})
