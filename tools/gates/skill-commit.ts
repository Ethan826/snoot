// Stand-in for the first failing run of the tests.
export interface Change {
  readonly path: string
  readonly before: string | null
  readonly after: string | null
  readonly required: ReadonlyArray<string>
}
export const notStarted = ""
export const noRetrospective = ""
export const commitProblems = (
  _changes: ReadonlyArray<Change>,
  _needsRetrospective: boolean,
  _own: string | undefined,
  _others: ReadonlyArray<string>,
): ReadonlyArray<string> => ["stand-in"]
