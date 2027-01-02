// Whether an agent had the required skills open for each change in a commit.
// skill-log.ts has the blind spots.
import { openSkills, parseLog, type SkillEvent } from "./skill-log.ts"
import { damagedLog } from "./skill-log.ts"

/** A staged file that needs skills. A hash is null where there is no file. */
export interface Change {
  readonly path: string
  readonly before: string | null
  readonly after: string | null
  /** No log has the mode of a file, so no edit explains a new mode. */
  readonly isModeChanged: boolean
  readonly required: ReadonlyArray<string>
}

type Log = ReadonlyArray<SkillEvent>

interface Edit {
  readonly path: string
  readonly before: string | null
  readonly after: string
}

export const notStarted =
  "skills: the hooks of Claude Code did not log this session. Start a new session in this repository.\n"

export const noRetrospective =
  "skills: this commit needs a retrospective. Read .claude/skills/retrospective/SKILL.md in the main agent, and look back at this commit.\n"

const refusal = (changes: ReadonlyArray<Change>) =>
  "skills: no logged edit explains these staged files, and the main agent does not have their skills open. Read each SKILL.md in the main agent, and review the file against it. Skills that a subagent reads do not count.\n"
  + changes
    .flatMap(({ path, required }) => [
      `  ${path}\n`,
      ...required.map((skill) => `    .claude/skills/${skill}/SKILL.md\n`),
    ])
    .join("")

/** Each edit of one log that was allowed and then made. */
const editsIn = (log: Log): ReadonlyArray<Edit> => {
  const results = new Map(
    log.flatMap((event) =>
      event.kind === "edited" ? [[event.id, event.after] as const] : [],
    ),
  )
  return log.flatMap((event) => {
    const after = event.kind === "editing" ? results.get(event.id) : undefined
    return event.kind === "editing" && after !== undefined
      ? [{ path: event.path, before: event.before, after }]
      : []
  })
}

/**
 * Whether a chain of edits leads from the old content to the new. It is a
 * breadth-first search. It ends, because each round adds a content that an edit
 * made, or stops.
 */
const isExplained = (change: Change, edits: ReadonlyArray<Edit>): boolean => {
  const ours = edits.filter(({ path }) => path === change.path)
  const reached = new Set([change.before])
  let size = 0
  while (size < reached.size) {
    size = reached.size
    ours
      .filter(({ before }) => reached.has(before))
      .forEach(({ after }) => reached.add(after))
  }
  return change.after !== null && reached.has(change.after)
}

/** Whether the main agent opened the retrospective skill for this commit. */
const lookedBack = (log: Log) => {
  const last = log.findLastIndex(({ kind }) => kind === "committed")
  return openSkills(log.slice(last + 1), null).has("retrospective")
}

/**
 * Why a commit may not go on. `own` is the text of the log of the session that
 * commits, if there is one, and `others` has the texts of the other logs.
 */
export const commitProblems = (
  changes: ReadonlyArray<Change>,
  needsRetrospective: boolean,
  own: string | undefined,
  others: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  if (changes.length === 0 && !needsRetrospective) return []
  if (own === undefined) return [notStarted]
  const log = parseLog(own)
  if (log === undefined) return [damagedLog]
  if (!log.some(({ kind }) => kind === "started")) return [notStarted]
  const logs = [log, ...others.map((text) => parseLog(text) ?? [])]
  const edits = logs.flatMap(editsIn)
  const open = openSkills(log, null)
  const refused = changes.filter(
    (change) =>
      !change.required.every((skill) => open.has(skill))
      && (change.isModeChanged || !isExplained(change, edits)),
  )
  return [
    ...(needsRetrospective && !lookedBack(log) ? [noRetrospective] : []),
    ...(refused.length > 0 ? [refusal(refused)] : []),
  ]
}
