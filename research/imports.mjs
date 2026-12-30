// Do imports resolve in a mirror made of links as they do in a full copy?
// DENO=<path> node research/imports.mjs
import { spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

const root = realpathSync(mkdtempSync(join(tmpdir(), "snoot-imports-")))
process.on("exit", () => rmSync(root, { recursive: true, force: true }))
const put = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}
const manifest = (name, rest) =>
  JSON.stringify({ name, version: "1.0.0", type: "module", ...rest })

const builds = ["deno", "bun", "node", "default"]
const conditions = builds.map((name) => [name, `./dist/${name}.js`])
put(
  "ws/packages/math/package.json",
  manifest("@acme/math", {
    imports: { "#inner": "./src/inner.ts" },
    exports: {
      ".": Object.fromEntries(conditions),
      "./state": "./src/helper.ts",
    },
  }),
)
builds.forEach((name) =>
  put(`ws/packages/math/dist/${name}.js`, `export const branch = "${name}"\n`),
)
put(
  "ws/packages/math/src/helper.ts",
  'export const helper: string = "helper"\nexport const state = { n: 0 }\n',
)
put("ws/packages/math/src/inner.ts", 'export const inner: string = "inner"\n')
put(
  "ws/packages/dep/package.json",
  manifest("@acme/dep", { exports: "./i.js" }),
)
put("ws/packages/dep/i.js", 'export const dep = "dep"\n')
put(
  "ws/node_modules/plain/package.json",
  manifest("plain", { exports: "./i.js" }),
)
put("ws/node_modules/plain/i.js", 'export const plain = "plain"\n')
mkdirSync(join(root, "ws/node_modules/@acme"))
for (const name of ["dep", "math"]) {
  const link = join(root, "ws/node_modules/@acme", name)
  symlinkSync(`../../packages/${name}`, link)
}

/** Real folders, with a link for each file and each node_modules folder. */
const mirror = (from, to) => {
  mkdirSync(to, { recursive: true })
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const [source, target] = [join(from, entry.name), join(to, entry.name)]
    if (entry.isDirectory() && entry.name !== "node_modules") {
      mirror(source, target)
    } else symlinkSync(source, target)
  }
}
cpSync(join(root, "ws"), join(root, "copy"), {
  recursive: true,
  verbatimSymlinks: true,
})
mirror(join(root, "ws"), join(root, "mirror"))

const example = `import { branch } from "@acme/math"
import { state as viaPackage } from "@acme/math/state"
import { helper, state } from "../helper.ts"
import { inner } from "#inner"
import { dep } from "@acme/dep"
import { plain } from "plain"
state.n = 7
const copies = viaPackage.n === 7 ? 1 : 2
console.log(JSON.stringify({ branch, helper, inner, dep, plain, copies }))
`
const { DENO } = process.env
const deno = [DENO, "run", "--no-remote", "--no-check", "--allow-read"]
const runtimes = {
  node: ["node"],
  bun: ["bun", "run"],
  ...(DENO && { deno }),
}
for (const [name, [command, ...words]] of Object.entries(runtimes)) {
  const [copy, linked] = ["copy", "mirror"].map((place) => {
    const folder = `${place}/packages/math`
    put(`${folder}/src/deep/example.ts`, example)
    put(`${folder}/src/deep/enum.ts`, "enum E { A = 1 }\nconsole.log(E.A)\n")
    const run = (file) =>
      spawnSync(command, [...words, `src/deep/${file}`], {
        cwd: join(root, folder),
        encoding: "utf8",
      })
    const outcome = run("example.ts")
    const text = outcome.stdout.trim() || outcome.stderr.slice(0, 300)
    return `${text} enum: ${run("enum.ts").status === 0 ? "runs" : "refused"}`
  })
  console.log(name, copy === linked ? "SAME" : "DIFFERENT", copy)
  if (copy !== linked) console.log("  mirror:", linked)
}
