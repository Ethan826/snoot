// Which skills an edit needs, and which skills an agent has open. The hook of
// Claude Code and the check of a commit share these rules, and
// docs/tasks/skills-check.md explains them. This file imports nothing, because
// the hook runs it from the text of the last commit. skill-hook.ts says how.
//
// Blind spots:
// - It shows that a skill was opened, and not that the agent followed it.
// - Only the commit-msg hook notices a change through a shell command.
// - Git does not run that hook for `git commit --no-verify`, a cherry-pick or a
//   rebase, or in a worktree whose branch does not have the hook yet. Nobody has
//   tried `git am` or `git revert`. The hook allows a commit by Codex, which
//   sets no Claude variable. But a program that an agent starts inherits the
//   variable, and counts as that agent. If a subagent commits, the hook looks at
//   the skills of the main agent.
// - The hooks of Git run the code on the disk, so an agent that changes the
//   check also changes the check of its own commit.
// - Nobody has seen a compaction that Claude Code starts by itself. If one in a
//   subagent sends no event that names it, its skills stay open in the log.
// - Claude Code may remove old results of tools from the context, and the user
//   may go back to an earlier message. Nobody has seen an event for either, so
//   the skills would stay open in the log.
// - An agent can write to the log.
// - These checks run only on the owner's Mac. GitHub cannot see the log.

/** The name of a subagent, or null for the main agent. */
export type Agent = string | null
/** Git's hash of the content of a file, or null if there is no file. */
type Hash = string | null
type Plain = "started" | "reset" | "batch" | "committed"

export type SkillEvent = { readonly agent: Agent } & (
  | { readonly kind: Plain }
  | { readonly kind: "opened"; readonly skill: string }
  | { readonly kind: "edited"; readonly id: string; readonly after: string }
  | {
      readonly kind: "editing"
      readonly id: string
      readonly path: string
      readonly before: Hash
    }
)

export const damagedLog =
  "skills: the log of this session has a line that the hook cannot read. Start a new session, and do not resume this one.\n"

const forCode = ["effect-v4", "readable-functional-code", "test-first"]
const isCode = /\.[mc]?[jt]s$/
const definesCheck =
  /^(?:tools\/gates\/.*|\.githooks\/.*|\.github\/workflows\/.*|eslint\.config\.js|eslint\.layers\.json|tsconfig(?:\.core)?\.json|vitest\.config\.ts|package\.json|\.claude\/settings\.json)$/

/** The skills for a file. It is new if the last commit does not have it. */
export const requiredSkills = (
  path: string,
  isNew: boolean,
): ReadonlyArray<string> => {
  const codeIn = (folder: string) =>
    isCode.test(path) && path.startsWith(`${folder}/`)
  const rows: ReadonlyArray<readonly [boolean, ReadonlyArray<string>]> = [
    [codeIn("src") || codeIn("tools") || codeIn("test"), forCode],
    [codeIn("src") || codeIn("tools"), ["exact-and-total"]],
    [codeIn("src") && isNew, ["decision-core-architecture"]],
    [definesCheck.test(path), ["gate-integrity"]],
  ]
  return rows.flatMap(([applies, skills]) => (applies ? skills : []))
}

/**
 * The skills that an agent has open. An agent can open a skill and edit a file
 * in one message, before it reads the skill. So a skill counts only after the
 * group of calls that opened it.
 */
export const openSkills = (
  events: ReadonlyArray<SkillEvent>,
  agent: Agent,
): ReadonlySet<string> => {
  const open = new Set<string>()
  const waiting = new Set<string>()
  events
    .filter((event) => event.agent === agent)
    .forEach((event) => {
      if (event.kind === "opened") waiting.add(event.skill)
      if (event.kind === "batch") waiting.forEach((skill) => open.add(skill))
      if (event.kind === "reset") open.clear()
      if (event.kind === "batch" || event.kind === "reset") waiting.clear()
    })
  return open
}

export const missingSkills = (
  events: ReadonlyArray<SkillEvent>,
  agent: Agent,
  path: string,
  isNew: boolean,
): ReadonlyArray<string> => {
  const open = openSkills(events, agent)
  return requiredSkills(path, isNew).filter((skill) => !open.has(skill))
}

export const editRefusal = (path: string, missing: ReadonlyArray<string>) =>
  `skills: ${path} needs skills that you have not opened. Read each whole file, then edit in your next message:\n`
  + missing.map((skill) => `  .claude/skills/${skill}/SKILL.md\n`).join("")

/** A field of a value from outside, or undefined if it has none. */
export const fieldOf = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null
    ? Reflect.get(value, name)
    : undefined

/** The fields of each kind of event that hold a text. */
const textFields = new Map<unknown, ReadonlyArray<string>>([
  ...["started", "reset", "batch", "committed"].map((k) => [k, []] as const),
  ["opened", ["skill"]],
  ["editing", ["id", "path"]],
  ["edited", ["id", "after"]],
])

const isEvent = (value: unknown): value is SkillEvent => {
  const isText = (name: string) => typeof fieldOf(value, name) === "string"
  const isNull = (name: string) => fieldOf(value, name) === null
  const kind = fieldOf(value, "kind")
  const hasBefore = kind !== "editing" || isText("before") || isNull("before")
  const hasAgent = isText("agent") || isNull("agent")
  return hasAgent && hasBefore && !!textFields.get(kind)?.every(isText)
}

const valueIn = (line: string): unknown => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

/** The events of a log, or undefined if the hook did not write all of it. */
export const parseLog = (
  text: string,
): ReadonlyArray<SkillEvent> | undefined => {
  const lines = text.split("\n")
  const events = lines.slice(0, -1).map(valueIn)
  return lines.at(-1) === "" && events.every(isEvent) ? events : undefined
}
