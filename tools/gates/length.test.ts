// Every file that Snoot owns has at most 250 lines, tests and tools included.
// The limit comes from the readable-functional-code skill. ESLint applies it
// to src alone, because it does not read tools.
// It reads the files that Git lists and that are on the disk, so it does not
// see a file that Git ignores, or code in a file of another kind.
import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { ownFiles } from "./files.ts"

const limit = 250

const files = ownFiles(".").filter((path) => /\.(ts|mjs|js|sh)$/.test(path))

const lineCount = (path: string) =>
  readFileSync(path, "utf8").trimEnd().split("\n").length

it("finds the files it has to measure", () => {
  expect(files.length).toBeGreaterThan(10)
  expect(files).toContain("tools/gates/length.test.ts")
  expect(files).toContain("src/domain/fence-mode.ts")
})

it.each(files)("%s has at most 250 lines", (path) => {
  expect(lineCount(path)).toBeLessThanOrEqual(limit)
})
