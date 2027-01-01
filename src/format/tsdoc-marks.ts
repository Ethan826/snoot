import {
  DocBlockTag,
  DocExcerpt,
  DocFencedCode,
  ExcerptKind,
  StandardTags,
  TSDocConfiguration,
  TSDocParser,
  TSDocTagSyntaxKind,
} from "@microsoft/tsdoc"
import type { DocNode, TextRange, TSDocTagDefinition } from "@microsoft/tsdoc"
import {
  Array as Arr,
  identity,
  Option,
  Order,
  pipe,
  Schema,
  String,
} from "effect"

/** A block tag that TSDoc sees, at the position of its `@`. */
export interface TsdocTag {
  readonly position: number
  readonly isExample: boolean
}

/**
 * A fence that TSDoc finds: the position of its opening marks, of its
 * closing marks, and of the end of the closing marks.
 */
export interface TsdocFence {
  readonly opening: number
  readonly closing: number
  readonly end: number
}

/** The block tags and the fences that TSDoc finds, in the order of the text. */
export interface TsdocMarks {
  readonly tags: ReadonlyArray<TsdocTag>
  readonly fences: ReadonlyArray<TsdocFence>
}

/**
 * The tags of which TSDoc keeps only the last block of a comment. The
 * configuration of the parser leaves them out, so that TSDoc keeps each of
 * them in the tree, as a tag that it does not know.
 */
const lastOnly: ReadonlyArray<TSDocTagDefinition> = [
  StandardTags.remarks,
  StandardTags.privateRemarks,
  StandardTags.deprecated,
  StandardTags.returns,
]

const exampleName = StandardTags.example.tagNameWithUpperCase

/** A lone CR: one that no LF follows. */
const loneCarriageReturn = /\r(?!\n)/g

const lineFeed = "\n"

/**
 * The tree gives the nodes one level after another, and not in the order of
 * the text, so the tags and the fences are sorted by position.
 */
const tagOrder = Order.mapInput(Order.Number, (tag: TsdocTag) => tag.position)
const fenceOrder = Order.mapInput(
  Order.Number,
  (fence: TsdocFence) => fence.opening,
)

const isBlockTag = Schema.is(Schema.instanceOf(DocBlockTag))
const isFencedCode = Schema.is(Schema.instanceOf(DocFencedCode))
const isExcerpt = Schema.is(Schema.instanceOf(DocExcerpt))

/** Every standard tag of TSDoc but those of `lastOnly`. */
const keptTags = Arr.difference(StandardTags.allDefinitions, lastOnly)

/**
 * The configuration of TSDoc with the tags of `keptTags`. It reads no
 * `tsdoc.json`, so a tag that a project defines is a tag that TSDoc does not
 * know. `clear(true)` removes the standard tags that the configuration starts
 * with.
 */
const configuration = new TSDocConfiguration()
configuration.clear(true)
configuration.addTagDefinitions(keptTags)

const parser = new TSDocParser(configuration)

/**
 * Reads a documentation comment, from `/**` to `*\/`, with TSDoc's parser,
 * and gives the block tags and the fences that it finds. Each position is a
 * position in `comment`.
 *
 * TSDoc ends a line only at LF, so each lone CR becomes LF first, which moves
 * no position. A block tag counts if TSDoc defines it as a block tag, in any
 * case, such as `@example` or `@param`, and not if it is a modifier such as
 * `@public`, or a tag that TSDoc does not know, such as `@Injectable`.
 *
 * If the parser throws, the error is not caught: a caught error could hide an
 * example, so it stops the run.
 */
export const readTsdocMarks = (comment: string): TsdocMarks => {
  const text = String.replace(comment, loneCarriageReturn, lineFeed)
  const nodes = allNodes(parser.parseString(text).docComment)
  return {
    tags: Arr.sort(Arr.getSomes(Arr.map(nodes, tagOf)), tagOrder),
    fences: Arr.sort(Arr.getSomes(Arr.map(nodes, fenceOf)), fenceOrder),
  }
}

/**
 * Every node of the tree, one level after another, without recursion, so
 * that the depth of the stack does not grow with the depth of the tree.
 * Each level is the children of the level before it.
 */
const allNodes = (root: DocNode): ReadonlyArray<DocNode> => {
  const nextLevel = (level: ReadonlyArray<DocNode>) =>
    Arr.isReadonlyArrayNonEmpty(level)
      ? Option.some([level, Arr.flatMap(level, childrenOf)] as const)
      : Option.none()
  return Arr.flatMap(Arr.unfold([root], nextLevel), identity)
}

const childrenOf = (node: DocNode): ReadonlyArray<DocNode> =>
  node.getChildNodes()

/** The block tag of the node, if it is one that TSDoc defines. */
const tagOf = (node: DocNode): Option.Option<TsdocTag> => {
  const describe = (tag: DocBlockTag): TsdocTag => ({
    position: tag.getTokenSequence().getContainingTextRange().pos,
    isExample: tag.tagNameWithUpperCase === exampleName,
  })
  return pipe(
    Option.liftPredicate(node, isBlockTag),
    Option.filter(isDefinedBlockTag),
    Option.map(describe),
  )
}

/** Whether TSDoc defines a block tag of this name, in any case. */
const isDefinedBlockTag = (tag: DocBlockTag): boolean => {
  const isSameBlockTag = (definition: TSDocTagDefinition) =>
    definition.syntaxKind === TSDocTagSyntaxKind.BlockTag
    && definition.tagNameWithUpperCase === tag.tagNameWithUpperCase
  return Arr.some(StandardTags.allDefinitions, isSameBlockTag)
}

/** The positions of the marks of the node, if it is a fence. */
const fenceOf = (node: DocNode): Option.Option<TsdocFence> =>
  Option.flatMap(Option.liftPredicate(node, isFencedCode), marksOf)

/**
 * The opening and closing marks of a fence, from its excerpts. The parser
 * gives every fence that it finds both excerpts.
 */
const marksOf = (fence: DocFencedCode): Option.Option<TsdocFence> => {
  const excerpts = Arr.filter(fence.getChildNodes(), isExcerpt)
  const rangeOf = (kind: ExcerptKind) => {
    const isOfKind = (excerpt: DocExcerpt) => excerpt.excerptKind === kind
    return Option.map(Arr.findFirst(excerpts, isOfKind), textRangeOf)
  }
  const marks = (opening: TextRange, closing: TextRange): TsdocFence => ({
    opening: opening.pos,
    closing: closing.pos,
    end: closing.end,
  })
  return Option.zipWith(
    rangeOf(ExcerptKind.FencedCode_OpeningFence),
    rangeOf(ExcerptKind.FencedCode_ClosingFence),
    marks,
  )
}

const textRangeOf = (excerpt: DocExcerpt): TextRange =>
  excerpt.content.getContainingTextRange()
