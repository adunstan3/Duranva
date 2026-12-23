const mostNotes = 8

/** The list items of a release's notes, as plain text. The notes come from outside the app, so anything else is left out. */
export function readNotes(notes: unknown): string[] {
  if (typeof notes !== 'string') return []
  return notes
    .split(/\r?\n/)
    .map((line) => /^\s*[-*]\s+(.+)$/.exec(line)?.[1]?.trim().slice(0, 300))
    .filter((note) => note !== undefined)
    .slice(0, mostNotes)
}
