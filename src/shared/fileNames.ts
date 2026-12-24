/** Files with these don't need them in their names. */
const unnamed = ['UNCLASSIFIED', 'CUI']
/** These are replaced when a drawing gets another classification. */
const usualMarks = ['CUI', 'CONFIDENTIAL', 'SECRET', 'SECRET-REL TO USA, FVEY', 'TOP SECRET']
const longestMark = 60

/** A classification as it's written in file names. Null up to CUI, which names don't need. */
export function fileMark(marking: string | undefined): string | null {
  // Windows doesn't allow these characters, such as in SECRET//NOFORN.
  const mark = (marking ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
    .slice(0, longestMark)
    .trim()
  return mark && !unnamed.includes(mark.toUpperCase()) ? mark : null
}

/** The classification in a file name, if it has one of the usual ones above CUI, also with something added. */
export const markInName = (name: string): string | null => /\(((?:TOP SECRET|SECRET|CONFIDENTIAL)\b[^)]*)\)/.exec(name)?.[1] ?? null

/** The name for a copy, with a number from the second one on. A classification stays at the end. */
export function copyName(name: string, number: number): string {
  const mark = markInName(name)
  const plain = mark ? name.replace(` (${mark})`, '') : name
  return `${plain} copy${number > 1 ? ` ${number}` : ''}${mark ? ` (${mark})` : ''}`
}

/**
 * Puts a classification at the end of a file name, in place of another one. Without one, only the
 * classification that the drawing had before is taken out, never a warning that somebody wrote.
 */
export function markedName(name: string, mark: string | null, before: string | null = null): string {
  if (mark && name.includes(`(${mark})`)) return name
  const old = [...(mark ? usualMarks : []), ...(before ? [before] : [])]
  const plain = old.reduce((left, other) => left.replaceAll(` (${other})`, ''), name)
  return mark ? `${plain} (${mark})` : plain
}
