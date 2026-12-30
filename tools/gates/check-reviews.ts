// Fails when a staged document has no review of its present text.
import {
  recordsPath,
  reviewProblems,
  stagedDocuments,
  stagedText,
} from "./reviews.ts"

const root = process.cwd()
const documents = stagedDocuments(root)
const records = stagedText(root, recordsPath).toString()
const problems = reviewProblems(documents, records)
problems.forEach((problem) => console.error(`reviews: ${problem}`))
if (problems.length > 0) {
  console.error(
    "reviews: FAIL. Run humanized-prose-review, then record it in docs/reviews.json.",
  )
  process.exitCode = 1
} else if (!process.argv.includes("--quiet")) {
  const waiting = Object.keys(JSON.parse(records).awaiting).length
  console.log(`reviews: OK. ${documents.size} documents, ${waiting} waiting.`)
}
