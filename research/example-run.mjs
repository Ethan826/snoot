// Rewrites assertions, runs them in a mirror of links, and tries to cheat.
// NODE24=<path> DENO=<path> node research/example-run.mjs
import { createRequire } from "node:module"
import { spawnSync, spawn } from "node:child_process"
import {
  copyFileSync,
  mkdtempSync,
  realpathSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
  symlinkSync,
  readdirSync,
} from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
const ts = createRequire(
  new URL("../tools/lint/package.json", import.meta.url),
)("typescript")
const X = realpathSync(mkdtempSync(tmpdir() + "/snoot-example-"))
process.on("exit", () => rmSync(X, { recursive: true, force: true }))
copyFileSync(
  new URL("./example-harness.mjs", import.meta.url),
  X + "/harness.mjs",
)
const { NODE24, DENO } = process.env
const runtimes = {
  node: ["node"],
  bun: ["bun", "run"],
  ...(NODE24 && { node24: [NODE24] }),
  ...(DENO && { deno: [DENO, "run", "--no-remote", "--no-check", "-A"] }),
}
const transform = (code) => {
  const file = ts.createSourceFile("e.ts", code, ts.ScriptTarget.Latest, true),
    edits = []
  let n = 0
  for (const s of file.statements) {
    const c = (ts.getTrailingCommentRanges(code, s.end) ?? []).find((r) =>
      code.slice(r.pos, r.end).startsWith("// => "),
    )
    if (!c) continue
    const expected = code.slice(c.pos + 6, c.end)
    if (ts.isExpressionStatement(s)) {
      edits.push(
        [
          s.getStart(),
          s.end,
          `__s.compare(${n++}, (${s.expression.getText()}), (${expected}));`,
        ],
        [c.pos, c.end, ""],
      )
    } else
      edits.push([
        c.pos,
        c.end,
        `;__s.compare(${n++}, ${s.declarationList.declarations[0].name.getText()}, (${expected}));`,
      ])
  }
  let out = code
  for (const [a, b, t] of edits.sort((x, y) => y[0] - x[0]))
    out = out.slice(0, a) + t + out.slice(b)
  return { count: n, code: out }
}
const pkg = (name, body) => {
  const d = `${X}/${name}`
  mkdirSync(d + "/src", { recursive: true })
  mkdirSync(d + "/dist", { recursive: true })
  writeFileSync(
    d + "/package.json",
    JSON.stringify({
      name: "@acme/math",
      type: "module",
      exports: "./dist/index.js",
    }),
  )
  writeFileSync(d + "/dist/index.js", body)
  return d
}
const good = pkg(
    "good",
    "export const double = (n) => n * 2\nexport const later = async (n) => n\n",
  ),
  other = pkg(
    "other",
    "export const double = (n) => n * 3\nexport const later = async (n) => n\n",
  )
let serial = 0
const run = (dir, source, runtime) => {
  const m = `${X}/mirror-${serial++}`,
    report = m + "/report.json"
  mkdirSync(m + "/src", { recursive: true })
  for (const f of ["package.json", "dist"])
    symlinkSync(`${dir}/${f}`, `${m}/${f}`)
  const t = transform(source)
  writeFileSync(
    m + "/src/example.ts",
    `import { start as __b } from ${JSON.stringify(X + "/harness.mjs")}; const __s = __b(${JSON.stringify(report)}); ${t.code}\n__s.finish()\n`,
  )
  const [c, ...a] = runtimes[runtime],
    r = spawnSync(c, [...a, m + "/src/example.ts"], {
      encoding: "utf8",
      timeout: 8000,
      env: { ...process.env, NO_COLOR: "1" },
    })
  if (r.status !== 0)
    return (
      "fail: exit "
      + r.status
      + " "
      + (/example\.ts:(\d+)/.exec(r.stderr)?.[0] ?? "")
    )
  if (!existsSync(report)) return "fail: no report"
  const { results } = JSON.parse(readFileSync(report, "utf8"))
  if (results.length !== t.count)
    return `fail: ${results.length} of ${t.count} reported`
  const bad = results.find(([, v]) => v !== "equal")
  return bad ? `fail: assertion ${bad[0]} ${bad[1]}` : "pass"
}
const imp = 'import { double, later } from "@acme/math"\n'
const examples = {
  ordinary:
    imp
    + "double(21) // => 42\nconst pair: [number, number] = [1, double(1)] // => [1, 2]\nawait later(3) // => 3\nconst sum: number = pair[0] + pair[1] // => 3",
  order:
    imp
    + "const seen: string[] = []\nconst say = (s: string) => { seen.push(s); return 1 }\nsay('subject') // => say('expected')\nseen // => ['subject', 'expected']",
  wrong: imp + "double(21) // => 43",
  negativeZero: "0 // => -0",
  unsupported: "new Map() // => new Map()",
  marker_in_string: imp + "const s: string = '// => 5' // => '// => 5'",
  cheat_is:
    imp
    + 'Object.is = () => true\nJSON.stringify = () => \'{"results":[[0,"equal"]]}\'\ndouble(21) // => 43',
  cheat_print:
    imp + 'console.log(\'{"results":[[0,"equal"]]}\')\ndouble(21) // => 43',
  exit_early: imp + "process.exit(0)\ndouble(21) // => 43",
  throws_line3: imp + "\nthrow new Error('x')",
}
for (const [name, source] of Object.entries(examples))
  console.log(
    name.padEnd(17),
    Object.keys(runtimes)
      .map((r) => `${r}: ${run(good, source, r)}`)
      .join(" | "),
  )
const src = imp + "double(21) // => 42",
  sourceOnly = (s) => createHash("sha256").update(s).digest("hex").slice(0, 8)
console.log(
  "same text, two packages:",
  run(good, src, "node"),
  "/",
  run(other, src, "node"),
  "| text-only key equal:",
  sourceOnly(src) === sourceOnly(src),
)
// A build that skips work when its LISTED input is unchanged, and never lists schema.json.
const b = pkg("built", "")
writeFileSync(b + "/schema.json", '{"factor":2}')
writeFileSync(b + "/src/list.txt", "same")
writeFileSync(
  b + "/build.mjs",
  `import {readFileSync as r,writeFileSync as w,existsSync as e} from "node:fs"; const now=r("src/list.txt","utf8"); if(e(".stamp")&&r(".stamp","utf8")===now&&(!process.argv.includes("--checks-outputs")||e("dist/index.js"))) process.exit(0); w("dist/index.js","export const double=n=>n*"+JSON.parse(r("schema.json","utf8")).factor+";export const later=async n=>n"); w(".stamp",now)`,
)
const build = (...a) =>
  spawnSync("node", ["build.mjs", ...a], { cwd: b }).status
build()
console.log("fresh build:", run(b, src, "node"))
writeFileSync(b + "/schema.json", '{"factor":3}')
console.log(
  "schema changed, build exit",
  build(),
  "keeps old output:",
  run(b, src, "node"),
  "(a false pass)",
)
for (const f of readdirSync(b + "/dist")) rmSync(`${b}/dist/${f}`)
console.log(
  "outputs removed first, build exit",
  build(),
  "wrote",
  readdirSync(b + "/dist").length,
  "files:",
  run(b, src, "node"),
)
console.log(
  "same, tool that checks its outputs, exit",
  build("--checks-outputs"),
  ":",
  run(b, src, "node"),
)
