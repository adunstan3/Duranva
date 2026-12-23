const unclassified = 'UNCLASSIFIED'
/** These are replaced when a drawing gets another classification. */
const usualMarks = ['CUI', 'CONFIDENTIAL', 'SECRET', 'SECRET-REL TO USA, FVEY', 'TOP SECRET']
const longestMark = 60

/** A classification as it's written in file names. Null if the name doesn't need one. */
export function fileMark(marking: string | undefined): string | null {
  // Windows doesn't allow these characters, such as in SECRET//NOFORN.
  const mark = (marking ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-')
    .slice(0, longestMark)
    .trim()
  return mark && mark.toUpperCase() !== unclassified ? mark : null
}

/**
 * Puts a classification at the end of a file name, in place of another one. Without one the name
 * stays as it is, so that a warning somebody wrote in it is never taken out.
 */
export function markedName(name: string, mark: string | null): string {
  if (!mark || name.includes(`(${mark})`)) return name
  const plain = usualMarks.reduce((left, other) => left.replaceAll(` (${other})`, ''), name)
  return `${plain} (${mark})`
}
