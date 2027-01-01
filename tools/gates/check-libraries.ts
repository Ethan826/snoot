// Fails when a task does not say which libraries the owner considered.
import { readFileSync } from "node:fs"
import { ownFiles } from "./files.ts"
import { earlierTasks, librariesProblems } from "./libraries.ts"

const tasks = ownFiles(process.cwd()).filter((path) =>
  /^docs\/tasks\/.*\.mdx?$/.test(path),
)
const pages = new Map(tasks.map((path) => [path, readFileSync(path, "utf8")]))
const problems = librariesProblems(pages)
problems.forEach((problem) => console.error(`libraries: ${problem}`))
if (problems.length > 0) {
  console.error(
    "libraries: FAIL. Ask the owner about each library, and write down the answer.",
  )
  process.exitCode = 1
} else {
  console.log(
    `libraries: OK. ${tasks.length} tasks, ${earlierTasks.length} from before the rule.`,
  )
}
