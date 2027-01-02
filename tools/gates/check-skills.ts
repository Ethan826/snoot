// The part of the skills check that Git runs. `message <file>` is for the
// commit-msg hook, and `committed` for the hooks after a commit or a merge.
// Those hooks start it only in a session of Claude Code. They ask for that in
// the shell, so that a person can commit while a file of the check is broken.
// skill-log.ts has the blind spots.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { needsRetrospective } from "./commits.ts"
import { commitProblems } from "./skill-commit.ts"
import { addToLog, isVendored, logFile, sharedFolder } from "./skill-hook.ts"
import { fieldOf, requiredSkills } from "./skill-log.ts"
import { git, stagedHashes, stagedPaths } from "./staged.ts"

const lostQuestions =
  'skills: the staged REVIEW.md has no section "Questions for the owner". Restore it.\n'

const notInstalled =
  "skills: a commit by an agent needs the installed packages. Run `bun run setup` in this worktree, and commit again.\n"

/** The function that needs a package, or undefined if none is installed. */
const questionsReader = async () => {
  try {
    const { ownerQuestions } = await import("./owner-questions.ts")
    return ownerQuestions
  } catch (error) {
    if (fieldOf(error, "code") === "ERR_MODULE_NOT_FOUND") return undefined
    throw error
  }
}

const stagedReview = () => {
  const isStaged = git("ls-files", "--cached", "--", "REVIEW.md") !== ""
  return isStaged ? git("show", ":REVIEW.md") : ""
}

/** The staged files that need skills, with the skills of each. */
const coveredChanges = (root: string, paths: ReadonlySet<string>) =>
  stagedHashes()
    .filter(({ path }) => paths.has(path))
    .filter(({ path }) => !isVendored({ fieldOf }, root, path))
    .map((change) => ({
      ...change,
      required: requiredSkills(change.path, change.before === null),
    }))
    .filter(({ required }) => required.length > 0)

/** The text of every log but one. */
const otherLogs = (own: string) => {
  const folder = dirname(own)
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .filter((name) => name.endsWith(".jsonl") && name !== basename(own))
    .map((name) => readFileSync(join(folder, name), "utf8"))
}

const refuse = (text: string) => {
  process.stderr.write(text)
  process.exitCode = 1
}

const checkMessage = async (log: string, root: string, messageFile: string) => {
  const ownerQuestions = await questionsReader()
  if (ownerQuestions === undefined) return refuse(notInstalled)
  const paths = stagedPaths()
  if (paths === undefined) throw new Error("cannot list the staged files")
  const questions = ownerQuestions(stagedReview())
  const own = existsSync(log) ? readFileSync(log, "utf8") : undefined
  const problems = commitProblems(
    coveredChanges(root, new Set(paths)),
    needsRetrospective(readFileSync(messageFile, "utf8"), paths),
    own,
    otherLogs(log),
  )
  const all = [...problems, ...(questions === undefined ? [lostQuestions] : [])]
  if (all.length > 0) return refuse(all.join(""))
  console.log(questions)
}

const [mode, file] = process.argv.slice(2)
const session = process.env["CLAUDE_CODE_SESSION_ID"] ?? ""
const log = logFile(sharedFolder("."), session)
if (mode === "committed") addToLog(log, [{ kind: "committed", agent: null }])
else if (mode === "message" && file !== undefined) {
  const root = git("rev-parse", "--show-toplevel").trimEnd()
  await checkMessage(log, root, file)
} else throw new Error("usage: check-skills.ts message <file> | committed")
