import { linkStyles } from '../arrows/links'
import type { ElementKind, LinkType, SceneElement } from '../scene/model'
import { circle, dot, fillColour, line, type SymbolItem } from './drawing'

/** Library items that add ordinary elements instead of a fixed drawing. */
export interface Preset {
  readonly kind: ElementKind
  readonly width: number
  readonly height: number
  readonly patch: Partial<SceneElement>
}

const area = (d: string) => `<path d="${d}" fill="${fillColour}" fill-opacity="0.5"/>`

const coverage: Record<string, { name: string; keywords: string; art: string; patch: Partial<SceneElement> }> = {
  beam: {
    name: 'Antenna beam',
    keywords: 'coverage sector directional range',
    art: area('M50 90L14 26A74 74 0 0 1 86 26Z') + dot(50, 90, 4),
    patch: { beamwidth: 60 }
  },
  area: {
    name: 'All-round coverage',
    keywords: 'omni circle range',
    art: circle(50, 50, 42) + dot(50, 50, 4),
    patch: { beamwidth: 360 }
  },
  rings: {
    name: 'Range rings',
    keywords: 'coverage distance circles',
    art: line('M50 8A42 42 0 1 1 49.9 8M50 22A28 28 0 1 1 49.9 22M50 36A14 14 0 1 1 49.9 36') + dot(50, 50, 4),
    patch: { beamwidth: 360, rings: 4, fill: 'transparent' }
  },
  jamming: {
    name: 'Jamming zone',
    keywords: 'coverage interference denied electronic attack',
    art: circle(50, 50, 42) + line('M22 78L78 22M14 62L62 14M38 86L86 38') + dot(50, 50, 4),
    patch: { beamwidth: 360, pattern: 'hatched', fill: '#E57373', stroke: '#C62828' }
  }
}

const linkArt: Record<Exclude<LinkType, 'plain'>, string> = {
  radio: line('M6 50H36L58 34L42 66L64 50H94'),
  radar: line('M6 50Q14 30 22 50T38 50T54 50T70 50T86 50H94'),
  wired: line('M6 44H94M6 56H94'),
  jammed: line('M6 50H14L20 36L32 64L44 36L56 64L68 36L80 64L86 50H94')
}

const linkLength = 240

export const presets: Readonly<Record<string, Preset>> = {
  ...Object.fromEntries(
    Object.entries(coverage).map(([key, { patch }]): [string, Preset] => [
      `coverage/${key}`,
      { kind: 'coverage', width: 400, height: 400, patch }
    ])
  ),
  ...Object.fromEntries(
    Object.keys(linkArt).map((link): [string, Preset] => [
      `link/${link}`,
      { kind: 'arrow', width: linkLength, height: 0, patch: { link: link as LinkType, ...linkStyles[link as LinkType].style } }
    ])
  )
}

export const presetItems: SymbolItem[] = [
  ...Object.entries(coverage).map(([key, { name, keywords, art }]) => ({
    id: `coverage/${key}`,
    name,
    category: 'Coverage and links' as const,
    keywords,
    size: 100,
    art
  })),
  ...Object.entries(linkArt).map(([link, art]) => ({
    id: `link/${link}`,
    name: linkStyles[link as LinkType].name,
    category: 'Coverage and links' as const,
    keywords: 'link line connection',
    size: 100,
    art
  }))
]
