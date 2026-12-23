/** A colour as people pick it: hue from 0 to 360, and how strong and how bright it is from 0 to 1. */
export interface Hsv {
  readonly h: number
  readonly s: number
  readonly v: number
}

export function toHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const v = Math.max(r, g, b)
  const range = v - Math.min(r, g, b)
  if (range === 0) return { h: 0, s: 0, v }
  const h = v === r ? (g - b) / range : v === g ? 2 + (b - r) / range : 4 + (r - g) / range
  return { h: (h * 60 + 360) % 360, s: range / v, v }
}

export function toHex({ h, s, v }: Hsv): string {
  const part = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return `#${[5, 3, 1].map((n) => part(n).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}
