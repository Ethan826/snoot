import { Schema } from "effect"

/**
 * The languages of the fences that Snoot checks. Snoot matches the first
 * word of an opening line exactly, so `TS` is another language.
 */
export const FenceLanguage = Schema.Enum({
  Ts: "ts",
  TypeScript: "typescript",
})

/** One of the {@link FenceLanguage} words. */
export type FenceLanguage = typeof FenceLanguage.Type
