import { Schema } from "effect"

/**
 * The words after `ts` that change what a fence promises.
 *
 * A fence without one of these words is an ordinary example. Snoot checks it
 * and runs it.
 */
export const FenceMode = Schema.Enum({
  NoRun: "no_run",
  CompileFail: "compile_fail",
  ShouldThrow: "should_throw",
  Ignore: "ignore",
})

/** One of the {@link FenceMode} words. */
export type FenceMode = typeof FenceMode.Type
