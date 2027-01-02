// A second, simple version of the rules in docs/tasks/skills-check.md, which
// the task calls the reference, and the random histories to try it on. It
// shares no code with the check. It knows what the log does not show: which
// skills are in the context of each agent, and how the file got its content.
//
// Blind spot: the test writes the lines of the logs itself. It does not see how
// skill-hook.ts writes them, which skill-hook.test.ts and skill-opened.test.ts
// check.
import { Arbitrary, Schema } from "effect"

type Action = "open" | "openMost" | "openAndEdit" | "edit" | "shell" | "compact"

export interface Step {
  readonly action: Action
  /** Agents 0 and 1 are in session 0, and 2 and 3 in session 1. */
  readonly agent: number
}

export interface History {
  readonly steps: ReadonlyArray<Step>
  /** The session whose log is damaged at the end, if any. */
  readonly damaged: number | undefined
  /** The damaged line. A number past the end counts on from the first line. */
  readonly line: number
}

export const sessionOf = (agent: number) => Math.floor(agent / 2)

/** Each action as often as its weight in the task says. */
const actions: ReadonlyArray<Action> = [
  ...(["open", "open", "open", "open"] as const),
  ...(["openMost", "openAndEdit", "shell", "compact"] as const),
  ...(["edit", "edit", "edit", "edit", "edit", "edit"] as const),
]
const agents = [0, 1, 2, 3]
const allSteps = actions.flatMap((action) =>
  agents.map((agent): Step => ({ action, agent })),
)
/** A log is damaged in one history of 20. */
const damages = Array.from({ length: 40 }, (_, index) =>
  index < 2 ? index : undefined,
)

/** One item of a list, each as likely as the others. */
const oneOf = <A>(items: ReadonlyArray<A>) =>
  Arbitrary.map(
    Arbitrary.schema(Schema.Literals(items.map((_, index) => index))),
    (index) => items.slice(index, index + 1),
  )

/** More numbers than a log has lines: two at the start, and 12 steps of four. */
const lineNumbers = Array.from({ length: 60 }, (_, index) => index)

const anyHistory = Arbitrary.map(
  Arbitrary.all([
    Arbitrary.array(oneOf(allSteps), { minLength: 2, maxLength: 12 }),
    oneOf(damages),
    oneOf(lineNumbers),
  ]),
  ([steps, [damaged], [line = 0]]): History => ({
    steps: steps.flat(),
    damaged,
    line,
  }),
)

interface World {
  /** The agents that have every required skill in their context. */
  readonly ready: ReadonlySet<number>
  /** Whether only allowed edits led from the last commit to this content. */
  readonly explained: boolean
  /** The session of each allowed edit, in order. */
  readonly edits: ReadonlyArray<number>
  /** Whether the hook refuses the edit of each step, if the step has one. */
  readonly refusals: ReadonlyArray<boolean | undefined>
}

const start: World = {
  ready: new Set(),
  explained: true,
  edits: [],
  refusals: [],
}

const without = (items: ReadonlySet<number>, gone: number) =>
  new Set([...items].filter((item) => item !== gone))

const afterEdit = (world: World, agent: number): World =>
  world.ready.has(agent)
    ? {
        ...world,
        edits: [...world.edits, sessionOf(agent)],
        refusals: [...world.refusals, false],
      }
    : { ...world, refusals: [...world.refusals, true] }

const take = (world: World, { action, agent }: Step): World => {
  const quiet = { ...world, refusals: [...world.refusals, undefined] }
  switch (action) {
    case "open":
      return { ...quiet, ready: new Set([...world.ready, agent]) }
    case "openMost":
      return quiet
    case "openAndEdit":
      return {
        ...afterEdit(world, agent),
        ready: new Set([...world.ready, agent]),
      }
    case "edit":
      return afterEdit(world, agent)
    case "shell":
      return { ...quiet, explained: false }
    case "compact":
      return { ...quiet, ready: without(world.ready, agent) }
  }
}

export interface Verdict {
  readonly refusals: ReadonlyArray<boolean | undefined>
  readonly changed: boolean
  readonly byChain: boolean
  readonly byAgent: boolean
  readonly edits: number
}

/** What the rules say about a history, if agent 0 then commits. */
export const judge = ({ steps, damaged }: History): Verdict => {
  const end = steps.reduce(take, start)
  const readable = damaged !== 0
  const lost = end.edits.some((session) => session === damaged)
  return {
    refusals: end.refusals,
    changed: end.edits.length > 0 || !end.explained,
    byChain: readable && end.explained && !lost,
    byAgent: readable && end.ready.has(0),
    edits: end.edits.length,
  }
}

/** Histories with a step that changes the file. */
export const histories = Arbitrary.filter(
  anyHistory,
  (history) => judge(history).changed,
)
