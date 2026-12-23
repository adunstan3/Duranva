import type { SceneElement } from '../scene/model'

type Loader = () => Promise<{ default: string }>

/** Fonts that other computers may not have, embedded in exports that use them. */
const files: Record<string, { family: string; regular: Loader; bold: Loader; italic?: Loader; boldItalic?: Loader }> = {
  // Stands in for Calibri wherever that isn't installed.
  Calibri: {
    family: 'Carlito',
    regular: () => import('@fontsource/carlito/files/carlito-latin-400-normal.woff2?inline'),
    bold: () => import('@fontsource/carlito/files/carlito-latin-700-normal.woff2?inline'),
    italic: () => import('@fontsource/carlito/files/carlito-latin-400-italic.woff2?inline'),
    boldItalic: () => import('@fontsource/carlito/files/carlito-latin-700-italic.woff2?inline')
  },
  Raleway: {
    family: 'Raleway',
    regular: () => import('@fontsource/raleway/files/raleway-latin-400-normal.woff2?inline'),
    bold: () => import('@fontsource/raleway/files/raleway-latin-700-normal.woff2?inline')
  },
  'Space Grotesk': {
    family: 'Space Grotesk',
    regular: () => import('@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?inline'),
    bold: () => import('@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?inline')
  }
}

/** The CSS that makes the fonts used by these elements available. */
export async function fontRules(elements: readonly SceneElement[]): Promise<string> {
  const rules = new Map<string, Promise<string>>()
  for (const { text, fontFamily, bold, italic } of elements) {
    const font = files[fontFamily]
    if (!text || !font) continue
    const slanted = italic ? (bold ? font.boldItalic : font.italic) : undefined
    const load = slanted ?? (bold ? font.bold : font.regular)
    const key = `${font.family}|${bold}|${!!slanted}`
    if (rules.has(key)) continue
    rules.set(
      key,
      load().then(
        ({ default: url }) =>
          `@font-face{font-family:"${font.family}";font-weight:${bold ? 700 : 400};font-style:${slanted ? 'italic' : 'normal'};src:url(${url}) format("woff2")}`
      )
    )
  }
  return (await Promise.all(rules.values())).join('')
}
