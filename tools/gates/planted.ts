import { cpSync, mkdirSync, mkdtempSync, realpathSync } from "node:fs"
import { rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

/** The repository root. Vitest runs there. */
export const repository = process.cwd()

/** A temporary folder that the caller removes. */
export const temporaryFolder = () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "snoot-gates-")))
  const remove = () => rmSync(root, { recursive: true, force: true })
  return { root, remove }
}

/** Copies Snoot's configuration and source, and links its installs. */
export const copyProject = (root: string): void => {
  mkdirSync(root, { recursive: true })
  const copied = [
    "src",
    "eslint.config.js",
    "eslint.layers.json",
    "package.json",
    "tsconfig.json",
    "tsconfig.core.json",
    "tools/gates",
    "tools/lint/bundle",
    "tools/lint/package.json",
  ]
  copied.forEach((path) =>
    cpSync(join(repository, path), join(root, path), { recursive: true }),
  )
  const linked = ["node_modules", "tools/lint/node_modules"]
  linked.forEach((path) =>
    symlinkSync(join(repository, path), join(root, path)),
  )
}

/** Writes files below a root, and creates the folders they need. */
export const plant = (
  root: string,
  files: Readonly<Record<string, string>>,
): void =>
  Object.entries(files).forEach(([path, text]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  })
