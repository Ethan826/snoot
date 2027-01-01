import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { expect, it } from "vitest"
import config from "../../vitest.config.ts"
import { repository } from "./planted.ts"

const setup = "tools/gates/git-environment.ts"

it("removes the variables that point Git at another repository", () => {
  const program =
    `await import(${JSON.stringify(join(repository, setup))});`
    + "console.log(Object.keys(process.env).filter((n) => /^GIT_/.test(n)))"
  const { stdout } = spawnSync("node", ["--input-type=module", "-e", program], {
    env: { ...process.env, GIT_DIR: "/nowhere", GIT_INDEX_FILE: "/none" },
    encoding: "utf8",
  })
  expect(stdout).toBe("[]\n")
})

it("runs before each test file", () => {
  expect(config.test?.setupFiles).toEqual([`./${setup}`])
})
