/**
 * Characters that a reader cannot see, or takes for a space: control and
 * format characters, spaces other than U+0020, line and paragraph separators,
 * private characters, everything that Unicode lets a program leave out when
 * it shows a text, the blank Braille pattern, the null notehead of music, two
 * blank hieroglyphs, the Khitan filler and the object replacement character.
 *
 * Blind spots: a visible character that looks like another one, such as a
 * Cyrillic letter in a Latin word, a character with no assigned meaning, the
 * names of files, and the target of a symbolic link.
 */
const invisible =
  /(?![ \t\n])[\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}\p{DI}\p{Co}\u{2800}\u{1D159}\u{13441}\u{13442}\u{16FE4}\u{FFFC}]/gu

const nameOf = (character: string) =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`

const decode = (bytes: Uint8Array): string | undefined => {
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    return decoder.decode(bytes)
  } catch {
    return undefined
  }
}

/** Each invisible character of a file, with its line. */
export const invisibleCharacters = (
  bytes: Uint8Array,
): ReadonlyArray<string> => {
  const text = decode(bytes)
  if (text === undefined) return ["not UTF-8 text"]
  return text
    .split("\n")
    .flatMap((line, index) =>
      [...line.matchAll(invisible)].map(
        ([character]) => `line ${index + 1}: ${nameOf(character)}`,
      ),
    )
}
