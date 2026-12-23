/** Calibri can't be bundled. Carlito has the same letter widths, so layouts match without it. */
const fallbacks: Record<string, string> = {
  Calibri: 'Carlito, sans-serif',
  Cambria: 'Georgia, serif',
  Georgia: 'serif',
  'Times New Roman': 'serif',
  Consolas: 'monospace',
  'Courier New': 'monospace'
}

export const fontFamilies = [
  'Calibri',
  'Arial',
  'Cambria',
  'Consolas',
  'Courier New',
  'Georgia',
  'Raleway',
  'Segoe UI',
  'Space Grotesk',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana'
]

const bundled = ['Carlito', 'Raleway', 'Space Grotesk']

export function fontStack(family: string): string {
  return `"${family}", ${fallbacks[family] ?? 'sans-serif'}`
}

/** Text is measured as it's drawn, so bundled fonts must be ready before the first drawing. */
export async function loadBundledFonts(): Promise<void> {
  await Promise.all(
    bundled.flatMap((family) => ['400', '700'].map((weight) => document.fonts.load(`${weight} 16px "${family}"`)))
  )
}
