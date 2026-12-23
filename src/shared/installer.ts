/** The version in an installer's file name, or null if the file isn't a Duranva installer. */
export const installerVersion = (fileName: string): string | null =>
  /^Duranva-Setup-(\d+\.\d+\.\d+)(?: ?\(\d+\))?\.exe$/i.exec(fileName)?.[1] ?? null

/** Positive when the first version is newer. */
export function compareVersions(a: string, b: string): number {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number))
  for (let i = 0; i < 3; i++) {
    const difference = (left![i] ?? 0) - (right![i] ?? 0)
    if (difference) return difference
  }
  return 0
}
