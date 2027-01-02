// The section of REVIEW.md with the questions that wait for the owner. The
// hook of a commit prints it, so that the coordinator repeats the whole list.
import { parse, postprocess, preprocess } from "micromark"

const title = "## Questions for the owner"

/** The section, without the blank lines after it, or undefined. */
export const ownerQuestions = (page: string): string | undefined => {
  const chunks = preprocess()(page, undefined, true)
  const events = postprocess(parse().document().write(chunks))
  const headings = events.flatMap(([kind, token, context]) => {
    const isHeading = ["atxHeading", "setextHeading"].includes(token.type)
    if (kind !== "enter" || !isHeading) return []
    const text = context.sliceSerialize(token)
    return [{ text, offset: token.start.offset }]
  })
  const first = headings.findIndex(({ text }) => text.trimEnd() === title)
  const start = headings.at(first)
  if (first === -1 || start === undefined) return undefined
  const end = headings.slice(first + 1).find(({ text }) => !/^###/.test(text))
  return page.slice(start.offset, end?.offset).trimEnd()
}
