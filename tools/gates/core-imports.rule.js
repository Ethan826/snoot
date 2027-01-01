// What the pure layers and the harness may import.
//
// The layer table in eslint.layers.json covers imports between layers. This
// rule covers packages and ambient state:
// - domain, features and format import only the data modules of `effect`
//   listed here. A capability type in domain may also name `Effect` and
//   `Scope`, through a type-only import.
// - harness runs inside a user's example, so it imports no package at all.
// - domain, features and format do not read `Date`, `Math.random` or
//   `globalThis`.
//
// Blind spots: it cannot see IO done by a function passed in as an argument,
// or a decision placed in an outer layer. Review looks for both.

/** Modules of `effect` that hold data and never run work. */
const dataModules = new Set([
  "Array",
  "Boolean",
  "Combiner",
  "Data",
  "Equal",
  "Equivalence",
  "Function",
  "HashMap",
  "HashSet",
  "Iterable",
  "Match",
  "Number",
  "Option",
  "Order",
  "Predicate",
  "Record",
  "Reducer",
  "Result",
  "Schema",
  "String",
  "Struct",
  "Tuple",
  "constant",
  "flow",
  "identity",
  "pipe",
])

/** Names that a capability type in domain may mention. */
const capabilityTypes = new Set(["Effect", "Scope"])

/**
 * Packages that format may parse with, each with its reason. The owner
 * approves each one.
 *
 * micromark (2026-12-29) reads Markdown. It runs in process, reads no files,
 * and gives the position of every part of a fence.
 *
 * @microsoft/tsdoc (2027-01-01) finds the tags and the fences of a comment, by
 * the rules of TSDoc. It runs in process, and gives the position of each.
 */
const formatPackages = new Set(["micromark", "@microsoft/tsdoc"])

const layerOf = (filename) =>
  /[\\/]src[\\/](domain|features|format|harness)[\\/]/.exec(filename)?.[1]

const isRelative = (source) => /^\.{1,2}\//.test(source)

const isTypeOnly = (declaration, specifier) =>
  declaration.importKind === "type" || specifier.importKind === "type"

const isAllowedName = (layer, declaration, specifier) => {
  if (specifier.type !== "ImportSpecifier") return false
  const name = specifier.imported.name
  return (
    dataModules.has(name)
    || (layer === "domain"
      && capabilityTypes.has(name)
      && isTypeOnly(declaration, specifier))
  )
}

export const coreImports = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      package: "{{layer}} may not import {{source}}.",
      name: "{{layer}} may not import {{name}} from effect.",
      dynamic: "{{layer}} may not use import() or import types.",
      ambient: "{{layer}} may not read {{name}}. Pass the fact in.",
    },
  },
  create(context) {
    const layer = layerOf(context.filename)
    if (layer === undefined) return {}
    const report = (node, messageId, data = {}) =>
      context.report({ node, messageId, data: { layer, ...data } })
    const isAllowedPackage = (source) =>
      isRelative(source) || (layer === "format" && formatPackages.has(source))
    const checkSource = (node) => {
      if (node.source === null || isAllowedPackage(node.source.value)) return
      report(node, "package", { source: node.source.value })
    }
    const checkAmbient = (node, name) => {
      if (layer !== "harness") report(node, "ambient", { name })
    }
    return {
      ImportDeclaration(node) {
        if (layer === "harness" || node.source.value !== "effect") {
          checkSource(node)
          return
        }
        if (node.specifiers.length === 0) checkSource(node)
        node.specifiers
          .filter((specifier) => !isAllowedName(layer, node, specifier))
          .forEach((specifier) =>
            report(specifier, "name", {
              name: specifier.imported?.name ?? specifier.local.name,
            }),
          )
      },
      ExportNamedDeclaration: checkSource,
      ExportAllDeclaration: checkSource,
      ImportExpression: (node) => report(node, "dynamic"),
      TSImportType: (node) => report(node, "dynamic"),
      TSImportEqualsDeclaration: (node) => report(node, "dynamic"),
      Identifier(node) {
        const isAmbient = node.name === "Date" || node.name === "globalThis"
        if (isAmbient && context.sourceCode.isGlobalReference(node)) {
          checkAmbient(node, node.name)
        }
      },
      "MemberExpression[object.name='Math'][property.name='random']": (node) =>
        checkAmbient(node, "Math.random"),
    }
  },
}
