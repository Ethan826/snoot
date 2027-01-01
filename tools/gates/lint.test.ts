// Plants one file for each rule that belongs to Snoot, runs ESLint and the
// core type check with the real configuration, and compares every report.
// The vendored rules have their own fixtures in tools/lint.
import { spawnSync } from "node:child_process"
import { join, relative } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  documented,
  edge,
  edges,
  layer,
  spellings,
  targets,
} from "./layer-cases.ts"
import { copyProject, plant, repository, temporaryFolder } from "./planted.ts"

const own = "snoot/core-imports"
const vocabulary = "no-restricted-syntax"
const words = "fences/words"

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
  "src/format/parser.ts": ['export { parse } from "micromark"\n'],
  "src/features/parser.ts": ['export { parse } from "micromark"\n', own],
  "src/domain/parser.ts": ['export { parse } from "micromark"\n', own],
  "src/format/near-parser.ts": ['export { x } from "micromark-core"\n', own],
  "src/format/import-type.ts": [
    'export type S = import("node:fs").Stats\n',
    own,
  ],
  "src/features/clock.ts": ["export const now = new Date(0)\n", own],
  "src/features/chance.ts": ["export const roll = Math.random()\n", own],
  "src/harness/effect.ts": ['export { Option } from "effect"\n', own],
  "src/runtime/word.ts": ['export const word = "no_run"\n', vocabulary],
  "src/runtime/language.ts": ['export const word = "ts"\n', words],
  "src/domain/long-language.ts": ['export const word = "typescript"\n', words],
  "src/format/marker.ts": ['export const word = "import.meta.vitest"\n', words],
  "src/runtime/template.ts": ["export const word = `ts`\n", words],
  "src/runtime/word-key.ts": ["export const words = { ts: 1 }\n", words],
  "src/runtime/compiler.ts": [
    'import ts from "typescript"\n'
      + 'export const load = () => import("typescript")\n'
      + "export const version = ts.version\n",
  ],
  "src/runtime/compiler-word.ts": [
    'import ts from "typescript"\n'
      + 'export const both = [ts.version, "typescript"]\n',
    words,
  ],
  "src/runtime/word-enum.ts": ["export enum Word {\n  ts = 1,\n}\n", words],
  "src/runtime/word-field.ts": [
    "export interface Words {\n  readonly ts: 1\n}\n",
    words,
  ],
  "src/runtime/word-signature.ts": [
    "export interface Words {\n  ts(): void\n}\n",
    words,
  ],
  "src/runtime/word-property.ts": ["export class A {\n  ts = 1\n}\n", words],
  "src/runtime/word-accessor.ts": [
    "export class A {\n  accessor ts = 1\n}\n",
    words,
  ],
  "src/runtime/word-abstract.ts": [
    "export abstract class A {\n  abstract ts: number\n}\n",
    words,
  ],
  "src/runtime/word-abstract-method.ts": [
    "export abstract class A {\n  abstract ts(): number\n}\n",
    words,
  ],
  "src/runtime/word-abstract-accessor.ts": [
    "export abstract class A {\n  abstract accessor ts: number\n}\n",
    words,
  ],
  "src/runtime/compiler-require.ts": [
    'import ts = require("typescript")\nexport const { version } = ts\n',
    "@typescript-eslint/no-require-imports",
  ],
  "src/runtime/word-method.ts": [
    "export class A {\n  ts() {\n    return this\n  }\n}\n",
    words,
  ],
  "src/runtime/word-computed.ts": [
    'const ts = "other"\nexport const words = { [ts]: 1 }\n',
  ],
  "src/runtime/compiler-type.ts": [
    'export type Node = import("typescript").Node\n',
  ],
  "src/runtime/compiler-export.ts": [
    'export * from "typescript"\nexport { version } from "typescript"\n',
  ],
  "src/runtime/compiler-module.ts": [
    'declare module "typescript" {\n  export const added: 1\n}\nexport {}\n',
  ],
  "src/runtime/near-word.ts": [
    '// "ts"\nexport const near = ["tsx", "TS", "a ts", "import.meta"]\n',
  ],
  "test/runtime/language.ts": ['export const word = "ts"\n'],
  "src/runtime/long.ts": [
    `${lines(251, (index) => `export const n${index} = 0`)}\n`,
    "max-lines",
  ],
  "src/runtime/tall.ts": [
    `export const tall = () => {\n${lines(30, () => "  void 0")}\n}\n`,
    "max-lines-per-function",
  ],
  "src/runtime/broken.ts": ["export const = 1\n", "parse error"],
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

interface FileReport {
  readonly filePath: string
  readonly messages: ReadonlyArray<{ readonly ruleId: string | null }>
}

const temporary = temporaryFolder()
// The folder above is called src, which once switched the layer rule off.
const project = { root: join(temporary.root, "src/snoot") }
const reported = new Map<string, ReadonlyArray<string>>()

beforeAll(() => {
  copyProject(project.root)
  const files = Object.entries(cases).map(([path, [text]]) => [path, text])
  const pairs = edges.map(({ path, text }) => [path, text])
  const spelled = Object.entries(spellings).map(([name, [text]]) => [
    `src/runtime/spelling-${name}.ts`,
    text,
  ])
  plant(
    project.root,
    Object.fromEntries([...targets, ...pairs, ...spelled, ...files]),
  )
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

afterAll(() => temporary.remove())

describe("Snoot's lint configuration", () => {
  it.each(Object.entries(cases))("%s", (path, [, ...rules]) => {
    expect(reported.get(path)).toEqual(rules)
  })

  it("reads eight layers from the document", () => {
    expect(documented).toHaveLength(8)
    expect(edges).toHaveLength(8 * 7 * 4)
  })

  it.each(edges)("$path reports $rules", ({ path, rules }) => {
    expect(reported.get(path)).toEqual(rules)
  })

  it.each(Object.entries(spellings))("spelling: %s", (name, [, ...rules]) => {
    expect(reported.get(`src/runtime/spelling-${name}.ts`)).toEqual(rules)
  })

  it("accepts the real source", () => {
    expect(reported.get("src/domain/fence-mode.ts")).toEqual([])
    expect(reported.get("src/domain/fence-language.ts")).toEqual([])
    expect(reported.get("src/domain/fence-marker.ts")).toEqual([])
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
