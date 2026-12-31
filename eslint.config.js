// The house rules come from tools/lint/bundle, a vendored copy pinned by
// hash. Only the parameters and the rules at the end belong to Snoot. ESLint
// runs from tools/lint, which has the TypeScript 6 that typescript-eslint needs.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildConfig } from "./tools/lint/bundle/eslint.rules.js"
import { coreImports } from "./tools/gates/core-imports.rule.js"
import { fenceWords } from "./tools/gates/fence-words.rule.js"
import { layerEdges } from "./tools/gates/layer-edges.rule.js"

const layers = JSON.parse(
  readFileSync(new URL("./eslint.layers.json", import.meta.url), "utf8"),
)

export default [
  ...buildConfig({
    tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)),
    layers,
    coreLayers: ["domain", "features", "format"],
    vocabularies: [
      {
        constant: "FenceMode",
        module: "src/domain/fence-mode.ts",
        names: ["no_run", "compile_fail", "should_throw", "ignore"],
      },
    ],
    aliases: { Array: ["Arr"], Record: ["Rec"], String: ["Str"] },
    ignores: [".claude/**", "tools/**"],
  }),
  {
    files: ["src/{domain,features,format,harness}/**/*.ts"],
    plugins: { snoot: { rules: { "core-imports": coreImports } } },
    rules: { "snoot/core-imports": "error" },
  },
  {
    files: ["src/**/*.ts"],
    plugins: { fences: { rules: { words: fenceWords } } },
    rules: { "fences/words": "error" },
  },
  {
    files: ["{src,test}/**/*.ts"],
    plugins: { layers: { rules: { edges: layerEdges } } },
    rules: { "layers/edges": "error" },
  },
  {
    // The budgets of the readable-functional-code skill. Prettier keeps the
    // line width.
    files: ["src/**/*.ts"],
    rules: {
      "max-lines": ["error", 250],
      "max-lines-per-function": ["error", 30],
      "max-depth": ["error", 3],
      complexity: ["error", 8],
    },
  },
]
