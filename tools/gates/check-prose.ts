// Runs the prose linter over every Markdown page that belongs to Snoot, in
// the current folder. Vendored copies are left out, because their own
// repository checks them. It also reads pages that git does not track yet, so
// a draft can fail here and not in CI.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { lintPage } from "./prose.ts"

const pages = execFileSync(
  "git",
  [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    "*.md",
    ":!.claude/skills/**",
    ":!tools/lint/**",
    ":!tools/tsdoc/**",
  ],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((path) => path !== "" && existsSync(path))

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
