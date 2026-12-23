/** Hides the user's own folder, which has their name in it, however it's written. */
export function withoutHome(text: string, home: string): string {
  const parts = home.split(/[\\/]+/).filter(Boolean)
  const escaped = parts.map((part) => {
    const plain = part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    const encoded = encodeURIComponent(part).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    return plain === encoded ? plain : `(?:${plain}|${encoded})`
  })
  return parts.length === 0 ? text : text.replace(new RegExp(escaped.join('[\\\\/]+'), 'gi'), '~')
}
