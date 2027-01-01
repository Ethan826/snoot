// The words that an author writes on an opening line, apart from the modes,
// each appear in one module of src. Other source uses the constant there, so
// a wrong spelling is a compile error. The vocabulary rule of the shared
// configuration protects the modes. It covers tests too, and the tests write
// these words out, because they state what an author types.
//
// The path of an import or an export is not a word, so source may import the
// typescript package.
//
// Blind spots: a word inside a longer string or a regular expression, a word
// built at run time, a property read with a dot, a key that takes its name from
// a variable, as in `{ ts }`, and everything outside src. It also reports a
// string that has another meaning, such as the file extension "ts", or the
// name of the package in `import.meta.resolve("typescript")`.

const words = [
  {
    names: ["ts", "typescript"],
    constant: "FenceLanguage",
    module: "src/domain/fence-language.ts",
  },
  {
    names: ["import.meta.vitest"],
    constant: "inSourceTestMarker",
    module: "src/domain/fence-marker.ts",
  },
]

/** The kinds of syntax in which a string is the path of a module. */
const modulePaths = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
  "ImportExpression",
  "TSImportType",
  "TSExternalModuleReference",
  "TSModuleDeclaration",
])

/** Reports a protected word that is a whole string or a key. */
export const fenceWords = {
  meta: {
    type: "problem",
    schema: [],
    messages: { word: "Use {{constant}} from {{module}}." },
  },
  create(context) {
    const path = context.filename.replaceAll("\\", "/")
    const check = (node, text) =>
      words
        .filter(({ names, module }) => {
          return names.includes(text) && !path.endsWith(`/${module}`)
        })
        .forEach(({ constant, module }) =>
          context.report({
            node,
            messageId: "word",
            data: { constant, module },
          }),
        )
    const isPath = ({ parent }) => modulePaths.has(parent.type)
    const checkName = (key, isComputed) => {
      if (!isComputed && key.type === "Identifier") check(key, key.name)
    }
    const checkKey = (node) => checkName(node.key, node.computed)
    return {
      Literal(node) {
        if (!isPath(node)) check(node, node.value)
      },
      Property(node) {
        if (!node.shorthand) checkName(node.key, node.computed)
      },
      TSEnumMember: (node) => checkName(node.id, node.computed),
      TSPropertySignature: checkKey,
      TSMethodSignature: checkKey,
      PropertyDefinition: checkKey,
      AccessorProperty: checkKey,
      MethodDefinition: checkKey,
      TSAbstractPropertyDefinition: checkKey,
      TSAbstractAccessorProperty: checkKey,
      TSAbstractMethodDefinition: checkKey,
      TemplateLiteral(node) {
        if (node.expressions.length === 0) {
          check(node, node.quasis[0].value.cooked)
        }
      },
    }
  },
}
