import theme from '@branding/durandal-theme.json'

export const themePalette = theme.palette.map(({ name, hex }) => ({ name, hex }))

/** Publishes the Durandal theme as CSS variables, e.g. `topBar` becomes `--topBar`. */
export function applyTheme(root: HTMLElement): void {
  for (const [name, value] of Object.entries(theme.ui)) root.style.setProperty(`--${name}`, value)
  root.style.setProperty('--font-heading', `'${theme.fonts.heading}', sans-serif`)
  root.style.setProperty('--font-body', `'${theme.fonts.body}', sans-serif`)
}
