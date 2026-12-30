// Plants one file for each rule that belongs to Snoot, runs ESLint and the
// core type check with the real configuration, and compares every report.
// The vendored rules have their own fixtures in tools/lint.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { copyProject, plant, repository, temporaryFolder } from "./planted.ts"

const own = "snoot/core-imports"
const layer = "no-restricted-imports"
const edge = "layers/edges"
const vocabulary = "no-restricted-syntax"

const lines = (count: number, text: (index: number) => string) =>
  Array.from({ length: count }, (_, index) => text(index)).join("\n")

/** Each planted file, and the rules that must report it. */
const cases: Readonly<Record<string, readonly [string, ...string[]]>> = {
  "src/domain/upward.ts": [
    'export { rule } from "../features/clean.ts"\n',
    edge,
    layer,
  ],
  "src/domain/type-upward.ts": [
    'import type { Rule } from "../features/clean.ts"\nexport type R = Rule\n',
    edge,
    layer,
  ],
  "src/shell/skips-facade.ts": [
    'export { rule } from "../features/clean.ts"\n',
    edge,
    layer,
  ],
  "src/domain/runs-work.ts": [
    'import { Effect } from "effect"\nexport const work = Effect.void\n',
    own,
  ],
  "src/features/names-work.ts": [
    'import type { Effect } from "effect"\nexport type W = Effect.Effect<1>\n',
    own,
  ],
  "src/features/submodule.ts": ['export { fork } from "effect/Fiber"\n', own],
  "src/features/package.ts": ['export { test } from "vitest"\n', own],
  "src/features/namespace.ts": [
    'import * as All from "effect"\nexport const pipe = All.pipe\n',
    own,
  ],
  "src/format/import-type.ts": [
    'export type S = import("node:fs").Stats\n',
    own,
  ],
  "src/features/clock.ts": ["export const now = new Date(0)\n", own],
  "src/features/chance.ts": ["export const roll = Math.random()\n", own],
  "src/harness/effect.ts": ['export { Option } from "effect"\n', own],
  "src/runtime/word.ts": ['export const word = "no_run"\n', vocabulary],
  "src/runtime/long.ts": [
    `${lines(251, (index) => `export const n${index} = 0`)}\n`,
    "max-lines",
  ],
  "src/runtime/tall.ts": [
    `export const tall = () => {\n${lines(30, () => "  void 0")}\n}\n`,
    "max-lines-per-function",
  ],
  "src/features/clean.ts": [
    'import { Option } from "effect"\n'
      + "export const rule = Option.some(1)\nexport type Rule = 1\n",
  ],
  "src/domain/capability.ts": [
    'import type { Effect } from "effect"\n'
      + "export interface Clock {\n  readonly now: Effect.Effect<number>\n}\n",
  ],
  "src/runtime/works.ts": [
    'import { Effect } from "effect"\nexport const work = Effect.void\n',
  ],
  "src/harness/alone.ts": ["export const same = Object.is\n"],
}

/**
 * What ARCHITECTURE.md lets each layer import. It is read from the document,
 * so the test fails if the rules and the document differ.
 */
const documented = readFileSync(join(repository, "ARCHITECTURE.md"), "utf8")
  .split("\n")
  .map((line) => /^\| `(\w+)` \|.*\| ([^|]+) \|$/.exec(line))
  .filter((row) => row !== null)
  .map(([, name = "", allowed = ""]) => ({ name, allowed }))

type Permission = "all" | "types" | "none"

const permission = (allowed: string, to: string): Permission => {
  if (allowed.includes(`types from \`${to}\``)) return "types"
  return allowed.includes(`\`${to}\``) ? "all" : "none"
}

const importOf = (kind: string, to: string, up: string) =>
  kind === "type"
    ? `export type { Target } from "${up}${to}/target.ts"\n`
    : `export { target } from "${up}${to}/target.ts"\n`

/** Every ordered pair of layers, as a type and a value, in src and test. */
const edges = documented.flatMap(({ name: from, allowed }) =>
  documented
    .filter(({ name: to }) => to !== from)
    .flatMap(({ name: to }) =>
      ["type", "value"].flatMap((kind) => {
        const granted = permission(allowed, to)
        const isAllowed =
          granted === "all" || (granted === "types" && kind === "type")
        return [
          {
            path: `src/${from}/${kind}-${to}.ts`,
            text: importOf(kind, to, "../"),
            isAllowed,
          },
          {
            path: `test/${from}/${kind}-${to}.test.ts`,
            text: importOf(kind, to, "../../src/"),
            isAllowed,
          },
        ]
      }),
    ),
)

const targets = documented.map(({ name }) => [
  `src/${name}/target.ts`,
  "export const target = 1\nexport type Target = 1\n",
])

interface FileReport {
  readonly filePath: string
  readonly messages: ReadonlyArray<{ readonly ruleId: string | null }>
}

const project = temporaryFolder()
const reported = new Map<string, ReadonlyArray<string>>()

beforeAll(() => {
  copyProject(project.root)
  const files = Object.entries(cases).map(([path, [text]]) => [path, text])
  const pairs = edges.map(({ path, text }) => [path, text])
  plant(project.root, Object.fromEntries([...targets, ...pairs, ...files]))
  const eslint = join(
    repository,
    "tools/lint/node_modules/eslint/bin/eslint.js",
  )
  const run = spawnSync("node", [eslint, "--format", "json", "src", "test"], {
    cwd: project.root,
    encoding: "utf8",
    maxBuffer: 2 ** 26,
  })
  const reports: ReadonlyArray<FileReport> = JSON.parse(run.stdout)
  reports.forEach(({ filePath, messages }) =>
    reported.set(
      relative(project.root, filePath).replaceAll("\\", "/"),
      [
        ...new Set(messages.map(({ ruleId }) => ruleId ?? "parse error")),
      ].sort(),
    ),
  )
}, 60_000)

afterAll(() => project.remove())

describe("Snoot's lint configuration", () => {
  it.each(Object.entries(cases))("%s", (path, [, ...rules]) => {
    expect(reported.get(path)).toEqual(rules)
  })

  it("reads eight layers from the document", () => {
    expect(documented).toHaveLength(8)
    expect(edges).toHaveLength(8 * 7 * 4)
  })

  it.each(edges)("$path is allowed: $isAllowed", ({ path, isAllowed }) => {
    const rules = reported.get(path) ?? ["not linted"]
    expect(rules.includes(edge)).toBe(!isAllowed)
    if (isAllowed) expect(rules).toEqual([])
  })

  it("accepts the real source", () => {
    expect(reported.get("src/domain/fence-mode.ts")).toEqual([])
  })
})

describe("the core type check", () => {
  it.each(["fetch", "process", "setTimeout", "Buffer"])(
    "does not know %s",
    (name) => {
      const root = join(project.root, "core", name)
      plant(root, {
        "src/domain/ambient.ts": `export const ambient = ${name}\n`,
        "tsconfig.json": JSON.stringify({
          extends: join(project.root, "tsconfig.core.json"),
          include: ["src"],
        }),
      })
      const tsc = join(repository, "node_modules/typescript/bin/tsc")
      const run = spawnSync("node", [tsc, "-p", root], { encoding: "utf8" })
      expect(run.stdout).toMatch(new RegExp(`Cannot find name '${name}'`))
    },
  )
})
