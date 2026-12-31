/**
 * How the lines of a comment start: what comes before the Markdown of a
 * line, what comes before a content line, what a blank line has, and what a
 * blank line with only a star has. In `tight`, only content lines have a
 * space after the star, so their Markdown starts where the fence starts only
 * if the star takes one space. The last two have no star on their other
 * lines, so TSDoc keeps their spaces, and the Markdown is indented.
 */
export const margins = {
  star: { before: " * ", content: " * ", blank: " *", star: " *" },
  deepStar: {
    before: "    * ",
    content: "    * ",
    blank: "    *",
    star: "    *",
  },
  starAndSpace: { before: " *  ", content: " *  ", blank: " *", star: " *" },
  tight: { before: " *", content: " * ", blank: " *", star: " *" },
  bare: { before: "", content: "", blank: "", star: "*" },
  indented: { before: "  ", content: "  ", blank: "", star: "  *" },
} as const

/**
 * The line endings, in the order in which a comment uses them. Each comment
 * starts at the ending of its plan and takes the next one for each line, so
 * every comment of three lines or more has all three.
 */
export const endingCycle = ["\n", "\r\n", "\r"] as const

/** The part of a margin that starts each kind of content line. */
export const marginParts = {
  none: "content",
  margin: "blank",
  star: "star",
} as const
