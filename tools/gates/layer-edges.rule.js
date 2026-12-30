// Which layer may import which, for source files and for their tests.
//
// The vendored lint bundle also checks the layer table, but only for files in
// src, and it cannot tell a type-only import from a value. This rule adds
// both. A file in test/<layer> may import what that layer may, and the layer
// itself.
//
// It covers import and export declarations, import(), import types and
// `import x = require()`. An import() whose path is not a plain string is
// refused, because nobody can tell where it leads.
//
// Blind spots: an import through a package name or a path alias escapes it,
// and Snoot has neither for its own layers. So does a call to a `require`
// that a file makes for itself.
import { readFileSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/** Paths count from here, so the folders above the repository do not matter. */
const root = fileURLToPath(new URL("../..", import.meta.url))

const table = JSON.parse(
  readFileSync(new URL("../../eslint.layers.json", import.meta.url), "utf8"),
)

/** Edges that allow types only. */
const typeOnly = { format: ["features"], facade: ["domain"] }

const layerAt = (path) => {
  const inside = relative(root, path)
  const layer = /^(?:src|test)[\\/](\w+)[\\/]/.exec(inside)?.[1]
  return layer !== undefined && Object.hasOwn(table, layer) ? layer : undefined
}

/** The text of a plain string, or undefined for anything else. */
const textOf = (node) => {
  if (node?.type === "TSLiteralType") return textOf(node.literal)
  if (node?.type === "TemplateLiteral" && node.quasis.length === 1) {
    return node.quasis[0].value.cooked
  }
  return typeof node?.value === "string" ? node.value : undefined
}

const isTypeOnly = (node) => {
  if (node.type === "TSImportType") return true
  const specifiers = node.specifiers ?? []
  const kind = node.importKind ?? node.exportKind
  const kindOf = (each) => each.importKind ?? each.exportKind
  return (
    kind === "type"
    || (specifiers.length > 0
      && specifiers.every((each) => kindOf(each) === "type"))
  )
}

export const layerEdges = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      edge: "{{from}} may not import {{to}}.",
      value: "{{from}} may import only types from {{to}}.",
      unknown: "{{from}} has an import whose path is not a plain string.",
    },
  },
  create(context) {
    const from = layerAt(context.filename)
    if (from === undefined) return {}
    const check = (node, path) => {
      const source = textOf(path)
      if (source === undefined) {
        context.report({ node, messageId: "unknown", data: { from } })
        return
      }
      if (!source.startsWith(".")) return
      const to = layerAt(resolve(dirname(context.filename), source))
      if (to === undefined || to === from) return
      const data = { from, to }
      if (!table[from].includes(to)) {
        context.report({ node, messageId: "edge", data })
      } else if (typeOnly[from]?.includes(to) && !isTypeOnly(node)) {
        context.report({ node, messageId: "value", data })
      }
    }
    return {
      ImportDeclaration: (node) => check(node, node.source),
      ExportNamedDeclaration: (node) => {
        if (node.source) check(node, node.source)
      },
      ExportAllDeclaration: (node) => check(node, node.source),
      ImportExpression: (node) => check(node, node.source),
      TSImportType: (node) => check(node, node.source ?? node.argument),
      TSExternalModuleReference: (node) => check(node, node.expression),
    }
  },
}
