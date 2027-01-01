// Runs the prose linter over every Markdown page that belongs to Snoot, in
// the current folder.
import { readFileSync } from "node:fs"
import { ownFiles } from "./files.ts"
import { lintPage } from "./prose.ts"

const pages = ownFiles(process.cwd()).filter((path) => path.endsWith(".md"))

const problems = pages.flatMap((path) => {
  const { output, problems: found } = lintPage(path, readFileSync(path, "utf8"))
  process.stdout.write(output)
  return found.map((problem) => `prose: ${path}: ${problem}`)
})
problems.forEach((problem) => console.error(problem))
if (!pages.includes("VISION.md")) {
  console.error("prose: FAIL: did not find VISION.md")
  process.exitCode = 2
} else if (problems.length > 0) process.exitCode = 1
else console.log(`prose: OK. ${pages.length} pages.`)
