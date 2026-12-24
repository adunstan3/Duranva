export type Part = 'comment' | 'keyword' | 'command' | 'number' | 'setting' | 'bracket' | 'plain'

const pattern = /(?<comment>(?<!\\)%[^\n]*)|(?<keyword>\\(?:begin|end|documentclass|usepackage|usetikzlibrary|definecolor|tikzset|foreach|newcommand|def)\b)|(?<command>\\(?:[A-Za-z]+|[^A-Za-z]))|(?<number>(?<![A-Za-z\d])-?(?:\d+\.?\d*|\.\d+)(?:cm|mm|pt|em|ex|in)?(?![A-Za-z\d]))|(?<setting>[A-Za-z][A-Za-z ]*(?==))|(?<bracket>[[\]{}();])/g

/** Splits code into pieces that are coloured differently. Together they're the whole code. */
export function highlight(code: string): { readonly part: Part; readonly text: string }[] {
  const pieces: { part: Part; text: string }[] = []
  let from = 0
  for (const match of code.matchAll(pattern)) {
    if (match.index > from) pieces.push({ part: 'plain', text: code.slice(from, match.index) })
    const part = Object.entries(match.groups!).find(([, text]) => text !== undefined)![0] as Part
    pieces.push({ part, text: match[0] })
    from = match.index + match[0].length
  }
  if (from < code.length) pieces.push({ part: 'plain', text: code.slice(from) })
  return pieces
}
