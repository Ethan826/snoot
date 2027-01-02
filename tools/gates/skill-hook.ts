// The hook of Claude Code that refuses an edit until the skills that AGENTS.md
// requires are open, and that writes the log of the skills. skill-log.ts has the
// rules and the blind spots.
//
// Claude Code runs both files from the last commit, as one text for `node -e`.
// An agent that breaks a file on the disk can then still repair it. A bug in the
// last commit can refuse every edit, so repair that with a shell command.
// Because of `-e`, this file imports values only from Node, and gets the rules
// as an argument. No name may be at the top of both files.
import { spawnSync } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync } from "node:fs"
import { readFileSync, realpathSync } from "node:fs"
import { homedir } from "node:os"
import { basename, dirname, join, relative } from "node:path"
import type * as SkillLog from "./skill-log.ts"
import type { SkillEvent } from "./skill-log.ts"

type Rules = Pick<
  typeof SkillLog,
  | "damagedLog"
  | "editRefusal"
  | "fieldOf"
  | "missingSkills"
  | "parseLog"
  | "requiredSkills"
>

const gitIn = (folder: string, ...args: ReadonlyArray<string>) => {
  const env = { ...process.env, LC_ALL: "C" }
  const all = ["-C", folder, ...args]
  const run = spawnSync("git", all, { encoding: "utf8", env })
  if (run.error !== undefined) throw run.error
  return { isDone: run.status === 0, text: run.stdout.trimEnd(), ...run }
}

const answerOf = (folder: string, ...args: ReadonlyArray<string>) => {
  const { isDone, text, stderr } = gitIn(folder, ...args)
  if (!isDone) throw new Error(stderr)
  return text
}

const absolute = ["rev-parse", "--path-format=absolute"] as const

/** The Git directory that all worktrees of a repository share. */
export const sharedFolder = (folder: string) =>
  answerOf(folder, ...absolute, "--git-common-dir")

export const logFile = (shared: string, session: string) => {
  if (!/^[\w-]+$/.test(session)) throw new Error(`bad session: ${session}`)
  return join(shared, "snoot-skills", `${session}.jsonl`)
}

/** Adds the lines in one write, so that two hooks do not mix their lines. */
export const addToLog = (file: string, events: ReadonlyArray<SkillEvent>) => {
  if (events.length === 0) return
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, events.map((e) => `${JSON.stringify(e)}\n`).join(""))
}

/** Whether a VENDORED.json above the file lists it. */
export const isVendored = (
  rules: Pick<Rules, "fieldOf">,
  root: string,
  path: string,
): boolean => {
  const parts = path.split("/")
  return parts.some((_, index) => {
    const folder = parts.slice(0, index).join("/")
    const manifest = join(root, folder, "VENDORED.json")
    if (!existsSync(manifest)) return false
    const files = rules.fieldOf(
      JSON.parse(readFileSync(manifest, "utf8")),
      "files",
    )
    return rules.fieldOf(files, parts.slice(index).join("/")) !== undefined
  })
}

const isOutside = /not a git repository|must be run in a work tree/

/** Where a file is in a worktree of this repository, if it is in one. */
const placeOf = (shared: string, file: string) => {
  let found = file
  while (!existsSync(found)) found = dirname(found)
  const real = realpathSync.native(found)
  const folder = found === file ? dirname(real) : real
  const asks = [...absolute, "--show-toplevel", "--git-common-dir"]
  const { isDone, text, stderr } = gitIn(folder, ...asks)
  if (!isDone && !isOutside.test(stderr)) throw new Error(stderr)
  const [root = "", common] = text.split("\n")
  return isDone && common === shared
    ? { root, path: relative(root, join(real, relative(found, file))) }
    : undefined
}

/** Whether Claude Code loads our copy of a skill and not a personal one. */
const isOurs = (project: string, skill: string) => {
  const file = `.claude/skills/${skill}/SKILL.md`
  const [ours, personal] = [join(project, file), join(homedir(), file)]
  if (!/^[\w-]+$/.test(skill) || !existsSync(ours)) return false
  return (
    !existsSync(personal) || readFileSync(ours).equals(readFileSync(personal))
  )
}

/** What one event of Claude Code says, and where its log is. */
interface Call {
  readonly rules: Rules
  readonly input: unknown
  readonly project: string
  readonly shared: string
  readonly log: string
  readonly agent: string | null
}

/** A text at the end of a path of fields, or undefined. */
const textAt = ({ rules, input }: Call, ...names: ReadonlyArray<string>) => {
  const value = names.reduce(rules.fieldOf, input)
  return typeof value === "string" ? value : undefined
}

const ourSkill = /^\.claude\/skills\/([\w-]+)\/SKILL\.md$/

/** The skill of a file that the Read tool returned whole, if it is ours. */
const skillRead = (call: Call) => {
  const path = textAt(call, "tool_input", "file_path")
  const part = (name: string) =>
    ["tool_response", "file", name].reduce(call.rules.fieldOf, call.input)
  const isWhole =
    part("startLine") === 1 && part("numLines") === part("totalLines")
  if (!isWhole || path === undefined || basename(path) !== "SKILL.md") return
  return ourSkill.exec(placeOf(call.shared, path)?.path ?? "")?.[1]
}

const skillLoaded = (call: Call) => {
  const skill = textAt(call, "tool_input", "skill")
  const success = ["tool_response", "success"]
  const isLoaded = success.reduce(call.rules.fieldOf, call.input) === true
  return isLoaded && skill !== undefined && isOurs(call.project, skill)
    ? skill
    : undefined
}

const opened = ({ agent }: Call, skill?: string): ReadonlyArray<SkillEvent> =>
  skill === undefined ? [] : [{ kind: "opened", agent, skill }]

/** The file of an edit and its skills, if the table covers the file. */
const coveredFile = (call: Call) => {
  const named = textAt(call, "tool_input", "file_path")
  const file = named ?? textAt(call, "tool_input", "notebook_path")
  if (file === undefined) throw new Error("the edit has no path")
  const place = placeOf(call.shared, file)
  if (place === undefined) return undefined
  const { root, path } = place
  const isNew = !gitIn(root, "cat-file", "-e", `HEAD:${path}`).isDone
  const isCovered =
    call.rules.requiredSkills(path, isNew).length > 0
    && !isVendored(call.rules, root, path)
  const real = join(root, path)
  const hash = () => answerOf(root, "hash-object", `--path=${path}`, "--", real)
  const content = existsSync(real) ? hash : () => null
  return isCovered ? { path, isNew, content } : undefined
}

const editId = (call: Call) => {
  const id = textAt(call, "tool_use_id")
  if (id === undefined) throw new Error("the edit has no id")
  return id
}

/** The line for an edit that may go on, or the reason to refuse it. */
const beforeEdit = (call: Call): ReadonlyArray<SkillEvent> | string => {
  const file = coveredFile(call)
  if (file === undefined) return []
  const { rules, agent, log } = call
  const text = existsSync(log) ? readFileSync(log, "utf8") : ""
  const events = rules.parseLog(text)
  if (events === undefined) return rules.damagedLog
  const { path, isNew, content } = file
  const missing = rules.missingSkills(events, agent, path, isNew)
  const id = editId(call)
  return missing.length > 0
    ? rules.editRefusal(path, missing)
    : [{ kind: "editing", agent, id, path, before: content() }]
}

const afterEdit = (call: Call): ReadonlyArray<SkillEvent> => {
  const after = coveredFile(call)?.content() ?? null
  const { agent } = call
  return after === null
    ? []
    : [{ kind: "edited", agent, id: editId(call), after }]
}

const afterTool = (call: Call) => {
  const tool = textAt(call, "tool_name")
  if (tool === "Read") return opened(call, skillRead(call))
  return tool === "Skill" ? opened(call, skillLoaded(call)) : afterEdit(call)
}

const atStart = (call: Call): ReadonlyArray<SkillEvent> => {
  const { agent } = call
  const isResumed = ["resume", "fork"].includes(textAt(call, "source") ?? "")
  const started: SkillEvent = { kind: "started", agent }
  return isResumed ? [started] : [started, { kind: "reset", agent }]
}

const atCommand = (call: Call): ReadonlyArray<SkillEvent> => {
  const skill = textAt(call, "command_name") ?? ""
  const { agent, project } = call
  return isOurs(project, skill)
    ? [...opened(call, skill), { kind: "batch", agent }]
    : []
}

const answerTo = (call: Call): ReadonlyArray<SkillEvent> | string => {
  const { agent } = call
  const event = textAt(call, "hook_event_name")
  switch (event) {
    case "SessionStart":
      return atStart(call)
    case "PostCompact":
      return [{ kind: "reset", agent }]
    case "PostToolBatch":
      return [{ kind: "batch", agent }]
    case "UserPromptExpansion":
      return atCommand(call)
    case "PostToolUse":
      return afterTool(call)
    case "PreToolUse":
      return beforeEdit(call)
    default:
      throw new Error(`no rule for the event ${event}`)
  }
}

/** Reads an event from standard input. Exit code 2 refuses an edit. */
export const runHook = (rules: Rules) => {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"))
  const project = process.env["CLAUDE_PROJECT_DIR"] ?? process.cwd()
  const shared = sharedFolder(project)
  const log = logFile(shared, String(rules.fieldOf(input, "session_id")))
  const named = rules.fieldOf(input, "agent_id")
  const agent = typeof named === "string" ? named : null
  const answer = answerTo({ rules, input, project, shared, log, agent })
  if (typeof answer !== "string") return addToLog(log, answer)
  process.stderr.write(answer)
  process.exitCode = 2
}
