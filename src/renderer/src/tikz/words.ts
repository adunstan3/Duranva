/** Letters and signs that LaTeX has commands for, in maths. */
export const signs: Readonly<Record<string, string>> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', div: '÷', pm: '±', cdot: '·', leq: '≤', geq: '≥', neq: '≠', approx: '≈', infty: '∞', degree: '°', partial: '∂', nabla: '∇', in: '∈', forall: '∀', exists: '∃', cup: '∪', cap: '∩', subset: '⊂', oplus: '⊕', otimes: '⊗', ell: 'ℓ', angle: '∠', perp: '⊥', parallel: '∥', sim: '∼', equiv: '≡', propto: '∝',
  rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', uparrow: '↑', downarrow: '↓', ldots: '…', cdots: '⋯', Leftrightarrow: '⇔', sum: '∑', prod: '∏', int: '∫', surd: '√', checkmark: '✓', emptyset: '∅', bigstar: '★', blacksquare: '■', blacktriangle: '▲'
}
/** Other names for the same signs. */
export const aliases: Readonly<Record<string, string>> = { le: '≤', ge: '≥', ne: '≠', to: '→', gets: '←', dots: '…', circ: '°', ast: '∗', star: '⋆', bullet: '•', langle: '⟨', rangle: '⟩', quad: '  ', qquad: '    ', prime: '′', hbar: 'ℏ', Re: 'ℜ', Im: 'ℑ' }

const commandFor = new Map(Object.entries(signs).map(([name, sign]) => [sign, name]))
const special: Readonly<Record<string, string>> = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#', _: '\\_', '%': '\\%', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}',
  '°': '\\ensuremath{^\\circ}', 'µ': '\\ensuremath{\\mu}', '•': '\\ensuremath{\\bullet}', '–': '--', '—': '---', '’': "'", '‘': '`', '“': '``', '”': "''", '…': '\\dots{}', '\u00a0': '~', '−': '\\ensuremath{-}', '²': '\\ensuremath{^2}', '³': '\\ensuremath{^3}', '′': "\\ensuremath{'}", '✔': '\\ensuremath{\\checkmark}', '∆': '\\ensuremath{\\Delta}', 'Ω': '\\ensuremath{\\Omega}', '⟨': '\\ensuremath{\\langle}', '⟩': '\\ensuremath{\\rangle}', 'ℏ': '\\ensuremath{\\hbar}'
}

/** The letters below and above a line that ordinary fonts have. */
const raised: Readonly<Record<string, string>> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ', i: 'ⁱ' }
const lowered: Readonly<Record<string, string>> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', a: 'ₐ', e: 'ₑ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' }

const quoted = (letter: string): string => {
  const [above, below] = [raised, lowered].map((letters) => Object.keys(letters).find((each) => letters[each] === letter))
  if (special[letter]) return special[letter]
  if (commandFor.has(letter)) return `\\ensuremath{\\${commandFor.get(letter)!}}`
  return above ? `\\ensuremath{^{${above}}}` : below ? `\\ensuremath{_{${below}}}` : letter
}

/** Letters that pdfLaTeX has no usual font for, such as those of other alphabets. */
export const unusualLetters = (code: string): string => [...new Set(code)].filter((letter) => letter > '\u017f' && !/[€™‚„†‡‰‹›]/.test(letter)).join('')

/** Words as LaTeX, with every line on its own. */
export const escapeWords = (text: string): string =>
  text
    .split('\n')
    .map((line) => [...line].map(quoted).join(''))
    // Hyphens in a row would turn into one long dash.
    .map((line, i) => (text.split('\n')[i]!.includes('--') ? line.replace(/-(?=-)/g, '-{}') : line))
    // An empty line still takes up room.
    .map((line, i, all) => (line.trim() || i === all.length - 1 ? line : '\\strut'))
    // LaTeX would take these for a setting of the line break.
    .map((line) => (/^\s*[[*]/.test(line) ? `{}${line}` : line))
    .join(' \\\\ ')

/** Simple maths as ordinary letters. Null if it takes a real equation. */
export function plainMaths(maths: string): string | null {
  let isPlain = true
  const shift = (letters: Readonly<Record<string, string>>) => (_all: string, group: string | undefined, single: string | undefined) => {
    const moved = [...(group ?? single ?? '')].map((letter) => letters[letter])
    if (moved.some((letter) => letter === undefined)) isPlain = false
    return moved.join('')
  }
  const text = maths
    .replace(/\\(?:mathrm|mathbf|mathit|mathsf|text|textrm|operatorname|mathcal|mathbb|vec|hat|bar)\s*\{([^{}]*)\}/g, (all, inner: string) => {
      if (/^\\(?:mathcal|mathbb|vec|hat|bar)/.test(all)) isPlain = false
      return inner
    })
    .replace(/\^\{?\\circ\}?/g, '°')
    .replace(/\\(?:left|right|displaystyle|,|;|:|!)/g, '')
    .replace(/\\([A-Za-z]+)\s*/g, (_all, name: string) => {
      const sign = signs[name] ?? aliases[name] ?? (/^(?:sin|cos|tan|log|ln|exp|max|min|det|lim)$/.test(name) ? name : undefined)
      if (sign === undefined) isPlain = false
      return sign ?? ''
    })
    .replace(/\^(?:\{([^{}]*)\}|(.))/g, shift(raised))
    .replace(/_(?:\{([^{}]*)\}|(.))/g, shift(lowered))
    .replace(/\\([%&#$_{}])/g, '$1')
  return isPlain && !/[\\{}]/.test(text) ? text.replaceAll('-', '−').trim() : null
}

/** What's written in a node. */
export interface ReadWords {
  readonly text: string
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  /** In points. */
  readonly size: number
  /** The name of a colour, or null for the usual one. */
  readonly colour: string | null
  /** All of it is maths that ordinary letters can't show. */
  readonly equation: string | null
}

const sizes: Readonly<Record<string, number>> = { tiny: 5, scriptsize: 7, footnotesize: 8, small: 9, normalsize: 10, large: 12, Large: 14.4, LARGE: 17.28, huge: 20.74, Huge: 24.88 }
const accents: Readonly<Record<string, string>> = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', c: '\u0327', v: '\u030c' }
/** Commands with words in them that show as they are. */
const wrappers = 'textbf|textit|textsl|emph|texttt|textsf|textrm|textsc|textnormal|underline|uline|mbox|fbox|makebox|text|textup|textmd|MakeUppercase'

/** Reads words from LaTeX. `font` is what applies to the whole node. `skip` hears what was left out. */
export function readWords(source: string, font: string, skip: (what: string) => void): ReadWords {
  let [bold, italic, underline, size, colour] = [false, false, false, 10, null as string | null]
  const look = (code: string) => {
    if (/\\bfseries|\\bf\b|\\textbf|\\boldmath/.test(code)) bold = true
    if (/\\itshape|\\it\b|\\em\b|\\slshape/.test(code)) italic = true
    for (const [, name] of code.matchAll(/\\([A-Za-z]+)/g)) size = sizes[name!] ?? size
    const exact = /\\fontsize\s*\{([\d.]+)(?:pt)?\}/.exec(code)
    if (exact) size = Number(exact[1])
    colour = /\\color\s*\{([^{}]+)\}/.exec(code)?.[1] ?? colour
  }
  look(font)

  let text = source.trim()
  // Settings at the start are for all of it. In the middle, they'd be for a part, which can't be shown.
  const settings = /^(?:\s*\\(?:bfseries|bf|itshape|it|em|slshape|sffamily|rmfamily|ttfamily|scshape|centering|raggedright|raggedleft|boldmath|strut|selectfont|normalfont|tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge|fontsize\s*\{[^{}]*\}\s*\{[^{}]*\}|color\s*\{[^{}]*\})(?![A-Za-z])\s*)+/.exec(text)
  if (settings) {
    look(settings[0])
    text = text.slice(settings[0].length)
  }
  // Something around all of the words.
  for (let whole; (whole = /^\\(textbf|textit|emph|textsl|underline|textcolor\s*\{([^{}]*)\})\s*\{((?:[^{}]|\{[^{}]*\})*)\}$/.exec(text)); text = whole[3]!.trim()) {
    if (whole[1] === 'textbf') bold = true
    else if (whole[1] === 'underline') underline = true
    else if (whole[1]!.startsWith('textcolor')) colour = whole[2]!
    else italic = true
  }

  const maths = /^\$\$?((?:[^$\\]|\\[\s\S])+)\$?\$$|^\\\(([\s\S]+)\\\)$/.exec(text)
  const inside = (maths?.[1] ?? maths?.[2])?.replace(/^\s*\\displaystyle/, '').trim()
  if (inside !== undefined && plainMaths(inside) === null) return { text: '', bold, italic, underline, size, colour, equation: inside }

  text = text
    .replace(/\\(?:begin|end)\s*\{(?:tabular|array|center|minipage)\}(?:\[[^\]]*\])?(?:\{[^{}]*\})?/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\\\\(?:\s*\[[-\d.]+\s*(?:pt|cm|mm|em|ex)\])?\s*|\\newline\s*|\\par\b\s*/g, '\n')
    .replace(/\\hline\s*/g, '')
    .replace(/\\ensuremath\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_all, inner: string) => `$${inner}$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_all, inner: string) => `$${inner}$`)
    .replace(/(^|[^\\])\$((?:[^$\\]|\\[\s\S])+)\$/g, (_all, before: string, inner: string) => {
      const simple = plainMaths(inner)
      if (simple === null) skip('formulas in the middle of words')
      return before + (simple ?? inner.replace(/\\([A-Za-z]+)/g, '$1').replace(/[{}]/g, ''))
    })
  if (/\\includegraphics/.test(text)) skip('pictures')
  text = text
    .replace(/\\(?:includegraphics|hspace|vspace|rule|phantom|hphantom|vphantom)\*?(?:\[[^\]]*\])?\s*\{[^{}]*\}(?:\{[^{}]*\})?/g, ' ')
    .replace(/\\(['`^"~=]|[cv](?=\s*\{))\s*\{?([A-Za-z])\}?/g, (_all, accent: string, letter: string) => (letter + accents[accent]!).normalize('NFC'))
    .replace(/\\textcolor\s*\{[^{}]*\}/g, '')
    .replace(new RegExp(`\\\\(?:${wrappers})\\s*(?=\\{)`, 'g'), (all) => {
      if (!/mbox|text\b|makebox|textrm|textsf|textnormal/.test(all)) skip('different letters within one text')
      return ''
    })
    .replace(/\\textbackslash(?:\{\})?/g, '\u0001')
    .replace(/\\textasciitilde(?:\{\})?/g, '\u0002')
    .replace(/\\textasciicircum(?:\{\})?/g, '^')
    .replace(/\\textless(?:\{\})?/g, '<')
    .replace(/\\textgreater(?:\{\})?/g, '>')
    .replace(/\\textbar(?:\{\})?/g, '|')
    .replace(/\\textbullet(?:\{\})?/g, '•')
    .replace(/\\textdegree(?:\{\})?/g, '°')
    .replace(/\\(?:ldots|dots)(?:\{\})?/g, '…')
    .replace(/\\(?:quad|qquad)\b/g, '  ')
    .replace(/\\([%&#$_{}])/g, (_all, sign: string) => ({ '{': '\u0003', '}': '\u0004' })[sign] ?? sign)
    .replace(/\\[ ,;:!/]/g, ' ')
    .replace(/\\([A-Za-z]+)\*?\s*/g, (_all, name: string) => {
      if (sizes[name] === undefined && !/^(?:bfseries|bf|itshape|it|sffamily|rmfamily|ttfamily|centering|strut|selectfont|normalfont|raggedright|raggedleft|noindent)$/.test(name)) skip(`\\${name} in words`)
      return ''
    })
    .replace(/~/g, '\u00a0')
    .replace(/-\{\}(?=-)/g, '-\u0005')
    .replace(/[{}]/g, '')
    .replace(/---/g, '—')
    .replace(/--/g, '–')
    .replace(/``/g, '“')
    .replace(/''/g, '”')
    .replace(/[ \t]+/g, ' ')
    .split('\u0001').join('\\')
    .split('\u0002').join('~')
    .split('\u0003').join('{')
    .split('\u0004').join('}')
    .split('\u0005').join('')
  return { text: text.split('\n').map((line) => line.trim()).join('\n').trim(), bold, italic, underline, size, colour, equation: null }
}
