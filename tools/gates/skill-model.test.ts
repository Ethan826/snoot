import { expect, it } from "@effect/vitest"
import { Arbitrary, Effect } from "effect"
import { commitProblems } from "./skill-commit.ts"
import { missingSkills, type SkillEvent } from "./skill-log.ts"
import { histories, judge, sessionOf } from "./skill-model.ts"
import type { History, Step, Verdict } from "./skill-model.ts"

const path = "test/a.ts"
const required = ["effect-v4", "readable-functional-code", "test-first"]
const nameOf = (agent: number) => (agent % 2 === 0 ? null : "sub")

type Logs = ReadonlyArray<ReadonlyArray<SkillEvent>>

interface Played {
  readonly logs: Logs
  readonly content: string
  readonly refusals: ReadonlyArray<boolean | undefined>
}

const begun: Played = {
  logs: [0, 1].map(() => [
    { kind: "started", agent: null },
    { kind: "reset", agent: null },
  ]),
  content: "first",
  refusals: [],
}

const write = (logs: Logs, agent: number, events: ReadonlyArray<SkillEvent>) =>
  logs.map((log, session) =>
    session === sessionOf(agent) ? [...log, ...events] : log,
  )

const opens = (agent: number, skills: ReadonlyArray<string>) =>
  skills.map((skill): SkillEvent => ({
    kind: "opened",
    agent: nameOf(agent),
    skill,
  }))

/** The edit of one agent, which the code of the hook allows or refuses. */
const edit = (played: Played, agent: number, index: number): Played => {
  const log = played.logs.at(sessionOf(agent)) ?? []
  const name = nameOf(agent)
  if (missingSkills(log, name, path, false).length > 0) {
    return { ...played, refusals: [...played.refusals, true] }
  }
  const id = `edit ${index}`
  return {
    logs: write(played.logs, agent, [
      { kind: "editing", agent: name, id, path, before: played.content },
      { kind: "edited", agent: name, id, after: id },
    ]),
    content: id,
    refusals: [...played.refusals, false],
  }
}

const play = (played: Played, step: Step, index: number): Played => {
  const { action, agent } = step
  const quiet = { ...played, refusals: [...played.refusals, undefined] }
  const batch: SkillEvent = { kind: "batch", agent: nameOf(agent) }
  const logged = (...events: ReadonlyArray<SkillEvent>) => ({
    ...quiet,
    logs: write(played.logs, agent, events),
  })
  switch (action) {
    case "open":
      return logged(...opens(agent, required), batch)
    case "openMost":
      return logged(...opens(agent, required.slice(1)), batch)
    case "openAndEdit": {
      // The other agent of the session ends a group of calls in between.
      const other = nameOf(agent) === null ? "sub" : null
      const open = write(played.logs, agent, [
        ...opens(agent, required),
        { kind: "batch", agent: other },
      ])
      const edited = edit({ ...played, logs: open }, agent, index)
      return { ...edited, logs: write(edited.logs, agent, [batch]) }
    }
    case "edit":
      return edit(played, agent, index)
    case "shell":
      return { ...quiet, content: `shell ${index}` }
    case "compact":
      return logged({ kind: "reset", agent: nameOf(agent) })
  }
}

/** The text of a log. The line with the number `damaged` cannot be read. */
const textOf = (log: ReadonlyArray<SkillEvent>, damaged?: number) =>
  log
    .map((event, index) => {
      const line = JSON.stringify(event)
      return `${index === damaged ? line.slice(1) : line}\n`
    })
    .join("")

/** Whether the check and the reference agree on a history. */
const agrees = (history: History, verdict: Verdict) => {
  const { logs, content, refusals } = history.steps.reduce(play, begun)
  const [own, ...others] = logs.map((log, session) =>
    textOf(
      log,
      session === history.damaged ? history.line % log.length : undefined,
    ),
  )
  const change = {
    path,
    before: "first",
    after: content,
    isModeChanged: false,
    required,
  }
  const passes = commitProblems([change], false, own, others).length === 0
  return (
    JSON.stringify(refusals) === JSON.stringify(verdict.refusals)
    && passes === (verdict.byChain || verdict.byAgent)
  )
}

const kindsOf = ({ refusals, byChain, byAgent, edits }: Verdict) => [
  ...(refusals.includes(true) ? ["a refused edit"] : []),
  ...(byChain && !byAgent && edits === 1 ? ["only a chain of one"] : []),
  ...(byChain && !byAgent && edits > 1 ? ["only a longer chain"] : []),
  ...(byAgent && !byChain ? ["only the main agent"] : []),
  ...(!byAgent && !byChain ? ["a refused commit"] : []),
]

it.effect("agrees with the reference on 20,000 random histories", () =>
  Effect.gen(function* () {
    const counts = new Map<string, number>()
    const result = yield* Arbitrary.checkEffect(
      histories,
      (history) => {
        const verdict = judge(history)
        kindsOf(verdict).forEach((kind) =>
          counts.set(kind, (counts.get(kind) ?? 0) + 1),
        )
        return agrees(history, verdict)
      },
      { runs: 20_000, size: 12, maxDiscards: 200_000, seed: "skills-check" },
    )
    expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    expect(result).toMatchObject({ _tag: "Passed", runs: 20_000 })
    console.log("histories:", Object.fromEntries(counts))
    const kinds = [
      "a refused edit",
      "only a chain of one",
      "only a longer chain",
      "only the main agent",
      "a refused commit",
    ]
    expect(kinds.filter((kind) => (counts.get(kind) ?? 0) < 500)).toEqual([])
  }),
)
