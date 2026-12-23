/** Small helpers for Office files, which use the same names under different prefixes. */
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

export const parseXml = (text: string): Element | null => {
  const document = new DOMParser().parseFromString(text, 'application/xml')
  return document.querySelector('parsererror') ? null : document.documentElement
}

export const children = (parent: Element | null | undefined, name?: string): Element[] =>
  parent ? [...parent.children].filter((child) => !name || child.localName === name) : []

/** Follows a path of child names. */
export function find(parent: Element | null | undefined, ...path: string[]): Element | null {
  let current = parent ?? null
  for (const name of path) current = children(current, name)[0] ?? null
  return current
}

export function numberOf(element: Element | null | undefined, name: string, fallback = 0): number {
  const text = element?.getAttribute(name)
  const value = text ? Number(text) : NaN
  return Number.isFinite(value) ? value : fallback
}

export const isOn = (element: Element | null | undefined, name: string) =>
  ['1', 'true', 'on'].includes(element?.getAttribute(name) ?? '')

export const relation = (element: Element | null | undefined, name: 'id' | 'embed') =>
  element?.getAttributeNS(relationships, name) ?? null
