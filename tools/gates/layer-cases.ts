import { readFileSync } from "node:fs"
import { join } from "node:path"
import { repository } from "./planted.ts"

/** The rule of Snoot that checks the layer table. */
export const edge = "layers/edges"

/** The rule of the vendored bundle that checks the same table in src. */
export const layer = "no-restricted-imports"

/**
 * What ARCHITECTURE.md lets each layer import. It is read from the document,
 * so the test fails if the rules and the document differ.
 */
export const documented = readFileSync(
  join(repository, "ARCHITECTURE.md"),
  "utf8",
)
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
export const edges = documented.flatMap(({ name: from, allowed }) =>
  documented
    .filter(({ name: to }) => to !== from)
    .flatMap(({ name: to }) =>
      ["type", "value"].flatMap((kind) => {
        const granted = permission(allowed, to)
        const isAllowed =
          granted === "all" || (granted === "types" && kind === "type")
        const inTest = isAllowed ? [] : [edge]
        const inSource = granted === "none" ? [edge, layer] : inTest
        return [
          {
            path: `src/${from}/${kind}-${to}.ts`,
            text: importOf(kind, to, "../"),
            rules: inSource,
          },
          {
            path: `test/${from}/${kind}-${to}.test.ts`,
            text: importOf(kind, to, "../../src/"),
            rules: inTest,
          },
        ]
      }),
    ),
)

/**
 * Every way to write one forbidden import, from runtime to features, and ways
 * that only look like it. The rule list is complete for each.
 */
const target = "../features/target.ts"
export const spellings: Readonly<
  Record<string, readonly [string, ...string[]]>
> = {
  named: [
    `import { target } from "${target}"\nexport const t = target\n`,
    edge,
    layer,
  ],
  namespace: [
    `import * as all from "${target}"\nexport const t = all.target\n`,
    edge,
    layer,
  ],
  bare: [`import "${target}"\n`, edge, layer],
  mixed: [
    `import { type Target, target } from "${target}"\n`
      + "export const t: Target = target\n",
    edge,
    layer,
  ],
  star: [`export * from "${target}"\n`, edge, layer],
  dynamic: [`export const load = () => import("${target}")\n`, edge],
  template: ["export const load = () => import(`" + target + "`)\n", edge],
  computed: [
    "export const load = (name: string) => import(`../${name}.ts`)\n",
    edge,
  ],
  "import-type": [`export type T = import("${target}").Target\n`, edge],
  "import-equals": [
    `import all = require("${target}")\nexport { all }\n`,
    "@typescript-eslint/no-require-imports",
    edge,
    layer,
  ],
  "in-string": [`export const text = 'import "${target}"'\n`],
  "in-comment": [`// import "${target}"\nexport const n = 1\n`],
  // The vendored rule matches this text too, which is a false alarm. The layer
  // rule of Snoot reports nothing here.
  "near-name": ['export { target } from "./features/target.ts"\n', layer],
}

export const targets = documented.map(({ name }) => [
  `src/${name}/target.ts`,
  "export const target = 1\nexport type Target = 1\n",
])
