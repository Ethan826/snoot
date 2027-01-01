import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"

/** The folders of the copies that another repository checks. */
const vendored = /^(?:\.claude\/skills|tools\/lint|tools\/tsdoc)\//

/**
 * The path of each file in a folder that belongs to Snoot. A file that Git does
 * not track yet counts, so a draft can fail a check here and not in CI. A file
 * that Git ignores, or that somebody deleted, does not.
 */
export const ownFiles = (root: string): ReadonlyArray<string> =>
  execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, encoding: "utf8" },
  )
    .split("\0")
    .filter((path) => path !== "" && !vendored.test(path))
    .filter((path) => existsSync(join(root, path)))
