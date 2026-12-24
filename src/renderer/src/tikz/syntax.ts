/** Small helpers for taking TikZ code apart. */

/** The words that TikZ itself knows for colours, as in the xcolor package. */
export const namedColours: Readonly<Record<string, string>> = {
  black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#00FF00', blue: '#0000FF', cyan: '#00FFFF', magenta: '#FF00FF', yellow: '#FFFF00', gray: '#808080', grey: '#808080', darkgray: '#404040', lightgray: '#BFBFBF', brown: '#BF8040', lime: '#BFFF00', olive: '#808000', orange: '#FF8000', pink: '#FFBFBF', purple: '#BF0040', teal: '#008080', violet: '#800080',
  ForestGreen: '#009B55', NavyBlue: '#006EB8', RoyalBlue: '#0071BC', Maroon: '#AF3235', Goldenrod: '#FFDF42', SkyBlue: '#46C5DD', Gray: '#949698', Green: '#00A64F', Red: '#ED1B23', Blue: '#2D2F92', Orange: '#F58137', Purple: '#99479B'
}

const closing: Readonly<Record<string, string>> = { '{': '}', '[': ']', '(': ')' }

/** Where the bracket at `start` ends. Braces inside always count. */
export function endOf(text: string, start: number): number {
  const [open, close] = [text[start]!, closing[text[start]!]!]
  let depth = 0
  for (let i = start; i < text.length; i++) {
    const letter = text[i]!
    if (letter === '\\') i++
    else if (letter === '{' && open !== '{') i = endOf(text, i)
    else if (letter === open) depth++
    else if (letter === close && --depth === 0) return i
  }
  throw new Error(`A ${open} in this code has no ${close}.`)
}

/** Splits at a sign, but not inside brackets or maths. */
export function splitAt(text: string, sign: string): string[] {
  const parts: string[] = []
  let from = 0
  for (let i = 0; i < text.length; i++) {
    const letter = text[i]!
    if (letter === '\\') i++
    else if (closing[letter]) i = endOf(text, i)
    else if (letter === '$') {
      const end = text.indexOf('$', i + 1)
      if (end > 0) i = end
    } else if (letter === sign) {
      parts.push(text.slice(from, i))
      from = i + 1
    }
  }
  return [...parts, text.slice(from)]
}

export const withoutBraces = (text: string): string => {
  const trimmed = text.trim()
  return trimmed.startsWith('{') && endOf(trimmed, 0) === trimmed.length - 1 ? withoutBraces(trimmed.slice(1, -1)) : trimmed
}

/** Takes out what's after a % on each line. */
export const withoutComments = (code: string): string => code.replace(/\r\n?/g, '\n').replace(/(^|[^\\])%[^\n]*\n?/g, '$1').replace(/(^|[^\\])%[^\n]*\n?/g, '$1')

/** One setting between square brackets. */
export interface Option {
  readonly key: string
  /** Null for a word by itself. */
  readonly value: string | null
}

export const readOptions = (text: string): Option[] =>
  splitAt(text, ',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [key, ...rest] = splitAt(part, '=')
      return rest.length === 0 ? { key: withoutBraces(part).replace(/\s+/g, ' '), value: null } : { key: key!.trim().replace(/\s+/g, ' '), value: withoutBraces(rest.join('=')) }
    })

/** In centimetres. */
const units: Readonly<Record<string, number>> = { cm: 1, mm: 0.1, in: 2.54, pt: 2.54 / 72.27, bp: 2.54 / 72, px: 2.54 / 72.27, pc: 12 * (2.54 / 72.27), em: 10 * (2.54 / 72.27), ex: 4.3 * (2.54 / 72.27) }
const turn = Math.PI / 180
const functions: Readonly<Record<string, (...given: number[]) => number>> = {
  sin: (a) => Math.sin(a! * turn), cos: (a) => Math.cos(a! * turn), tan: (a) => Math.tan(a! * turn), asin: (a) => Math.asin(a!) / turn, acos: (a) => Math.acos(a!) / turn, atan: (a) => Math.atan(a!) / turn, atan2: (y, x) => Math.atan2(y!, x!) / turn,
  sqrt: (a) => Math.sqrt(a!), abs: (a) => Math.abs(a!), exp: (a) => Math.exp(a!), ln: (a) => Math.log(a!), log10: (a) => Math.log10(a!), pow: (a, b) => a! ** b!, min: Math.min, max: Math.max, mod: (a, b) => a! % b!, int: (a) => Math.trunc(a!), floor: (a) => Math.floor(a!), ceil: (a) => Math.ceil(a!), round: (a) => Math.round(a!), veclen: (a, b) => Math.hypot(a!, b!)
}

export interface Amount {
  /** In centimetres if it has a unit. */
  readonly value: number
  readonly hasUnit: boolean
}

/** Works out a sum such as `2*\x + 1cm`, whose macros are filled in already. Null if it isn't one. */
export function calculate(text: string): Amount | null {
  const tokens = withoutBraces(text).match(/(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|\\?[A-Za-z][A-Za-z0-9]*|[-+*/^(),]|\S/g) ?? []
  let at = 0
  let hasUnit = false
  let isWrong = tokens.length === 0
  const wrong = () => {
    isWrong = true
    return 0
  }
  const sum = (): number => {
    let value = product()
    while (tokens[at] === '+' || tokens[at] === '-') value += tokens[at++] === '+' ? product() : -product()
    return value
  }
  const product = (): number => {
    let value = power()
    while (tokens[at] === '*' || tokens[at] === '/') value = tokens[at++] === '*' ? value * power() : value / power()
    return value
  }
  const power = (): number => {
    if (tokens[at] === '-' || tokens[at] === '+') return tokens[at++] === '-' ? -power() : power()
    const base = single()
    return tokens[at] === '^' ? base ** (at++, power()) : base
  }
  const single = (): number => {
    const token = tokens[at++]
    if (token === undefined) return wrong()
    let value: number
    if (token === '(' || token === '{') {
      value = sum()
      if (![')', '}'].includes(tokens[at++] ?? '')) return wrong()
    } else if (/^[\d.]/.test(token)) value = Number(token)
    else if (token === 'pi') value = Math.PI
    else if (token === 'e') value = Math.E
    // Nobody knows how wide the page is.
    else if (/^\\(?:text|line|column)width$/.test(token)) {
      hasUnit = true
      value = 12
    } else if (functions[token]) {
      if (tokens[at] !== '(') value = functions[token](single())
      else {
        const given: number[] = []
        do {
          at++
          given.push(sum())
        } while (tokens[at] === ',')
        if (tokens[at++] !== ')') return wrong()
        value = functions[token](...given)
      }
    } else return wrong()
    const unit = tokens[at]
    if (unit !== undefined && units[unit] !== undefined) {
      at++
      hasUnit = true
      value *= units[unit]
    } else if (unit !== undefined && /^\\(?:text|line|column)width$/.test(unit)) value *= single()
    return value
  }
  const value = sum()
  return isWrong || at < tokens.length || !Number.isFinite(value) ? null : { value, hasUnit }
}

/** The values that \foreach goes through, with the dots filled in. */
export function listOf(text: string): string[] {
  const parts = splitAt(withoutBraces(text), ',').map((part) => part.trim())
  const values: string[] = []
  parts.forEach((part, i) => {
    if (part !== '...' && part !== '\\ldots' && part !== '\\dots') return void values.push(part)
    const [before, last, end] = [Number(values.at(-2)), Number(values.at(-1)), Number(parts[i + 1])]
    if (!Number.isFinite(last) || !Number.isFinite(end)) {
      const [from, to] = [values.at(-1)?.charCodeAt(0), parts[i + 1]?.charCodeAt(0)]
      if (values.at(-1)?.length === 1 && from && to) for (let code = from + 1; code < to; code++) values.push(String.fromCharCode(code))
      return
    }
    const step = values.length > 1 && Number.isFinite(before) ? last - before : Math.sign(end - last)
    if (step === 0) return
    for (let n = last + step; (step > 0 ? n < end - 1e-6 : n > end + 1e-6) && values.length < 5000; n += step) values.push(String(Number(n.toFixed(6))))
  })
  return values
}
