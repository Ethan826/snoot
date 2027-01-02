import { describe, expect, it } from "vitest"
import { commitProblems, type Change } from "./skill-commit.ts"
import { noRetrospective, notStarted } from "./skill-commit.ts"
import { damagedLog, type SkillEvent } from "./skill-log.ts"

const text = (...events: ReadonlyArray<SkillEvent>) =>
  events.map((event) => `${JSON.stringify(event)}\n`).join("")

const started: SkillEvent = { kind: "started", agent: null }
const committed: SkillEvent = { kind: "committed", agent: null }
const read = (agent: string | null, ...skills: ReadonlyArray<string>) => [
  ...skills.map((skill): SkillEvent => ({ kind: "opened", agent, skill })),
  { kind: "batch", agent } as const,
]
const edit = (
  id: string,
  before: string | null,
  after: string,
  path = "test/a.ts",
): ReadonlyArray<SkillEvent> => [
  { kind: "editing", agent: null, id, path, before },
  { kind: "edited", agent: null, id, after },
]
const change = (
  before: string | null,
  after: string | null,
  path = "test/a.ts",
): Change => ({
  path,
  before,
  after,
  isModeChanged: false,
  required: ["one", "two"],
})

const refused = (...paths: ReadonlyArray<string>) => [
  "skills: no logged edit explains these staged files, and the main agent does not have their skills open. Read each SKILL.md in the main agent, and review the file against it. Skills that a subagent reads do not count.\n"
    + paths
      .map(
        (path) =>
          `  ${path}\n    .claude/skills/one/SKILL.md\n    .claude/skills/two/SKILL.md\n`,
      )
      .join(""),
]

describe("commitProblems, for a changed file", () => {
  it("accepts a chain of edits from two sessions", () => {
    const own = text(started, ...edit("1", "B", "C"))
    const other = text(started, ...edit("1", "A", "B"))
    expect(commitProblems([change("A", "C")], false, own, [other])).toEqual([])
  })

  it("refuses a change of mode beside a logged edit", () => {
    const own = text(started, ...edit("1", "A", "B"))
    const changed = { ...change("A", "B"), isModeChanged: true }
    expect(commitProblems([changed], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("accepts a new file that an edit made", () => {
    const own = text(started, ...edit("1", null, "B"))
    expect(commitProblems([change(null, "B")], false, own, [])).toEqual([])
  })

  it("refuses an edit after a change by a shell command", () => {
    const own = text(started, ...edit("1", "shell", "C"))
    expect(commitProblems([change("A", "C")], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("accepts an edit after one that took back a shell change", () => {
    const own = text(
      started,
      ...edit("1", "shell", "A"),
      ...edit("2", "A", "C"),
    )
    expect(commitProblems([change("A", "C")], false, own, [])).toEqual([])
  })

  it("ends on edits that go around in a circle", () => {
    const own = text(started, ...edit("1", "A", "B"), ...edit("2", "B", "A"))
    expect(commitProblems([change("A", "C")], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("does not use an edit of another file", () => {
    const own = text(started, ...edit("1", "A", "B", "test/b.ts"))
    expect(commitProblems([change("A", "B")], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("does not join two edits of different sessions with one id", () => {
    const own = text(started, {
      kind: "editing",
      agent: null,
      id: "1",
      path: "test/a.ts",
      before: "A",
    })
    const other = text(started, {
      kind: "edited",
      agent: null,
      id: "1",
      after: "B",
    })
    expect(commitProblems([change("A", "B")], false, own, [other])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("accepts any change if the main agent has the skills open", () => {
    const own = text(started, ...read(null, "one", "two"))
    expect(commitProblems([change("A", "B")], false, own, [])).toEqual([])
    expect(commitProblems([change("A", null)], false, own, [])).toEqual([])
  })

  it("refuses a change if only a subagent has the skills open", () => {
    const own = text(started, ...read("sub", "one", "two"))
    expect(commitProblems([change("A", "B")], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("refuses a deletion without the skills", () => {
    const own = text(started, ...edit("1", "A", "B"))
    expect(commitProblems([change("A", null)], false, own, [])).toEqual(
      refused("test/a.ts"),
    )
  })

  it("lists each file that it refuses", () => {
    const changes = [
      change("A", "B", "test/a.ts"),
      change("A", "B", "test/b.ts"),
    ]
    expect(commitProblems(changes, false, text(started), [])).toEqual(
      refused("test/a.ts", "test/b.ts"),
    )
  })
})

describe("commitProblems, for a log", () => {
  it("accepts a commit of other files with no log", () => {
    expect(commitProblems([], false, undefined, [])).toEqual([])
    expect(commitProblems([], false, "{", [])).toEqual([])
  })

  it("refuses a covered file if the hooks did not start", () => {
    expect(commitProblems([change("A", "B")], false, undefined, [])).toEqual([
      notStarted,
    ])
    expect(commitProblems([], true, text(...read(null, "one")), [])).toEqual([
      notStarted,
    ])
    expect(notStarted).toBe(
      "skills: the hooks of Claude Code did not log this session. Start a new session in this repository.\n",
    )
  })

  it("refuses a covered file if the log of the session is damaged", () => {
    const own = `${text(started, ...read(null, "one", "two"))}{`
    expect(commitProblems([change("A", "B")], false, own, [])).toEqual([
      damagedLog,
    ])
    expect(damagedLog).toBe(
      "skills: the log of this session has a line that the hook cannot read. Start a new session, and do not resume this one.\n",
    )
  })

  it("accepts a commit if only the log of another session is damaged", () => {
    const own = text(started, ...edit("1", "A", "B"))
    expect(commitProblems([change("A", "B")], false, own, ["{"])).toEqual([])
  })

  it("does not use an edit in a damaged log", () => {
    const other = `${text(started, ...edit("1", "A", "B"))}{`
    expect(
      commitProblems([change("A", "B")], false, text(started), [other]),
    ).toEqual(refused("test/a.ts"))
  })
})

describe("commitProblems, for the retrospective", () => {
  const look = read(null, "retrospective")

  it("wants the skill open in the main agent", () => {
    expect(commitProblems([], true, text(started, ...look), [])).toEqual([])
    const sub = text(started, ...read("sub", "retrospective"))
    expect(commitProblems([], true, sub, [])).toEqual([noRetrospective])
    expect(noRetrospective).toBe(
      "skills: this commit needs a retrospective. Read .claude/skills/retrospective/SKILL.md in the main agent, and look back at this commit.\n",
    )
  })

  it("wants the skill again after a commit", () => {
    const own = [started, ...look, committed]
    expect(commitProblems([], true, text(...own), [])).toEqual([
      noRetrospective,
    ])
    expect(commitProblems([], true, text(...own, ...look), [])).toEqual([])
  })

  it("reports a refused file and a missing retrospective together", () => {
    expect(commitProblems([change("A", "B")], true, text(started), [])).toEqual(
      [noRetrospective, ...refused("test/a.ts")],
    )
  })
})
