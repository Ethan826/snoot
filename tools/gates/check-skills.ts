// The part of the skills check that Git runs. `message <file>` is for the
// commit-msg hook, and `committed` for the hooks after a commit or a merge.
// skill-log.ts has the blind spots. Only a commit by an agent needs the
// installed packages, and it fails without them.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { needsRetrospective } from "./commits.ts"
import { commitProblems } from "./skill-commit.ts"
import { addToLog, isVendored, logFile, sharedFolder } from "./skill-hook.ts"
import { fieldOf, requiredSkills } from "./skill-log.ts"
import { git, stagedHashes, stagedPaths } from "./staged.ts"

const lostQuestions =
  'skills: the staged REVIEW.md has no section "Questions for the owner". Restore it.\n'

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

const checkMessage = async (log: string, root: string, messageFile: string) => {
  // This file imports a package. A person may commit where none is installed.
  const { ownerQuestions } = await import("./owner-questions.ts")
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
  process.stderr.write(all.join(""))
  if (all.length > 0) process.exitCode = 1
  else console.log(questions)
}

/** Without this variable, a person commits. */
const session = process.env["CLAUDE_CODE_SESSION_ID"]
const [mode, file] = process.argv.slice(2)
if (session !== undefined) {
  const log = logFile(sharedFolder("."), session)
  const root = git("rev-parse", "--show-toplevel").trimEnd()
  if (mode === "committed") addToLog(log, [{ kind: "committed", agent: null }])
  else if (mode === "message" && file !== undefined) {
    await checkMessage(log, root, file)
  } else throw new Error("usage: check-skills.ts message <file> | committed")
}
