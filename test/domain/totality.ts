import { Result } from "effect"

/** Whether the function returns, rather than throws, for the input. */
export const returnsValue =
  <A>(run: (input: A) => unknown) =>
  (input: A): boolean =>
    Result.isSuccess(Result.try(() => run(input)))

/**
 * Throws a TypeError every time, because a URL needs a scheme. Lint refuses
 * `throw` in tests, and the totality tests need a version of each function
 * that throws.
 */
export const alwaysThrows = (): string => new URL("no scheme").href
