import { box, circle, dot, line, plot, shape, solid, strokeColour, thin, type SymbolItem } from './drawing'

const base = 'M36 95H64'
const row = (count: number, at: (i: number) => string) => Array.from({ length: count }, (_, i) => at(i)).join('')

const helix = plot(150, (t) => [22 + 66 * t - 6 * Math.cos(t * 12 * Math.PI) + 6, 50 + 20 * Math.sin(t * 12 * Math.PI)])

const spiralArm = (turn: number) =>
  plot(110, (t) => {
    const angle = t * 5 * Math.PI + turn
    return [50 + 36 * t * Math.cos(angle), 50 + 36 * t * Math.sin(angle)]
  })

/** The solid triangles of a Sierpinski gasket. */
function sierpinski(x: number, y: number, side: number, depth: number): string {
  const height = side * 0.866
  if (depth === 0) return `M${x} ${y}L${x + side / 2} ${y - height}L${x + side} ${y}Z`
  const half = side / 2
  return (
    sierpinski(x, y, half, depth - 1) +
    sierpinski(x + half, y, half, depth - 1) +
    sierpinski(x + half / 2, y - height / 2, half, depth - 1)
  )
}

const antennas: Record<string, { name: string; keywords?: string; art: string }> = {
  dipole: {
    name: 'Dipole',
    keywords: 'half-wave wire',
    art: line(`M6 26H45M55 26H94M45 26V38M55 26V38M50 48V95${base}`) + box(41, 38, 18, 10, 2) + dot(45, 26) + dot(55, 26)
  },
  'folded-dipole': {
    name: 'Folded dipole',
    art: line(`M45 38H16a8 8 0 0 1 0-16H84a8 8 0 0 1 0 16H55M45 38V48M55 38V48M50 58V95${base}`) + box(41, 48, 18, 10, 2)
  },
  turnstile: {
    name: 'Turnstile',
    keywords: 'crossed dipole circular',
    art: line(`M6 34H94M24 14L76 54M50 34V95${base}`) + circle(50, 34, 5)
  },
  monopole: {
    name: 'Monopole',
    keywords: 'quarter-wave vertical',
    art: '<ellipse cx="50" cy="80" rx="42" ry="11" fill="%FILL%"/>' + line('M50 80V8') + dot(50, 80, 3.5)
  },
  'ground-plane': {
    name: 'Ground plane',
    keywords: 'radials vertical',
    art: line(`M50 52V6M50 52L12 74M50 52L88 74M50 52L32 80M50 52L68 80M50 52V95${base}`) + circle(50, 52, 4)
  },
  whip: {
    name: 'Whip',
    keywords: 'vehicle vertical',
    art: line('M50 66C50 44 53 26 66 6M50 80V78L44 76L56 73L44 70L56 67L50 66') + box(38, 80, 24, 9, 2) + line('M22 93H78')
  },
  collinear: {
    name: 'Collinear',
    keywords: 'omni vertical',
    art:
      box(45, 6, 10, 18, 3) + box(45, 32, 10, 18, 3) + box(45, 58, 10, 18, 3) +
      line(`M50 24c-7 1-7 7 0 8M50 50c-7 1-7 7 0 8M50 76V95${base}`)
  },
  yagi: {
    name: 'Yagi',
    keywords: 'yagi-uda beam directional',
    art: line('M8 50H94M12 12V88M42 22V78M58 25V75M74 28V72M90 31V69M27 16V45M27 55V84') + circle(27, 50, 5)
  },
  'log-periodic': {
    name: 'Log-periodic',
    keywords: 'lpda wideband directional',
    art: line(
      `M8 47H94M8 53H94${row(9, (i) => {
        const x = Math.round((10 + 86 * (1 - 0.8 ** i)) * 10) / 10
        const h = Math.round(41 * 0.8 ** i * 10) / 10
        return `M${x} ${i % 2 ? 53 : 47}V${50 - h}M${x} ${i % 2 ? 47 : 53}V${50 + h}`
      })}`
    )
  },
  horn: {
    name: 'Horn',
    keywords: 'microwave waveguide',
    art:
      shape('M8 39H34L82 14V86L34 61H8Z') +
      '<ellipse cx="82" cy="50" rx="8" ry="36" fill="%FILL%"/>' +
      line('M34 39V61M20 61V76M14 76H26')
  },
  'parabolic-dish': {
    name: 'Parabolic dish',
    keywords: 'reflector microwave satellite',
    art:
      shape('M56 6Q8 44 56 82Q46 44 56 6Z') +
      line('M53 14L82 44L53 74M32 46V72M32 72L20 95M32 72L44 95M14 95H50') +
      circle(82, 44, 4)
  },
  cassegrain: {
    name: 'Cassegrain',
    keywords: 'dish subreflector',
    art:
      shape('M52 6Q0 50 52 94Q40 50 52 6Z') +
      shape('M28 45H42L50 38V62L42 55H28') +
      line('M50 14L82 38M50 86L82 62') +
      shape('M82 36Q94 50 82 64Q86 50 82 36Z')
  },
  'corner-reflector': {
    name: 'Corner reflector',
    keywords: 'directional',
    art: line('M84 10L22 50L84 90M22 50H62M62 24V44M62 56V76M72 6V18M58 15V27M44 24V36M72 94V82M58 85V73M44 76V64') + circle(62, 50, 4)
  },
  loop: {
    name: 'Loop',
    keywords: 'magnetic direction finding',
    art: line(`M45 73A34 34 0 1 1 55 73M45 73V80M55 73V80M50 88V95${base}`) + box(40, 80, 20, 8, 2)
  },
  rhombic: {
    name: 'Rhombic',
    keywords: 'hf wire directional',
    art: line('M10 46L50 18L88 46M10 54L50 82L88 54M88 46L94 48L82 50L94 52L88 54M2 46H10M2 54H10') + dot(10, 46) + dot(10, 54) + dot(50, 18, 3) + dot(50, 82, 3)
  },
  beverage: {
    name: 'Beverage',
    keywords: 'long wire hf receive',
    art: line('M4 86H96M10 44H90M10 44V60M10 72V86M36 44V86M64 44V86M90 44V54L95 56L85 60L95 64L85 68L90 70V86') + box(4, 60, 12, 12, 2) + dot(36, 44) + dot(64, 44)
  },
  patch: {
    name: 'Patch',
    keywords: 'microstrip planar gps',
    art: box(10, 10, 80, 80, 4) + `<rect x="28" y="24" width="44" height="40" fill="${strokeColour}" fill-opacity="0.3"/>` + line('M46 64V90M54 64V90')
  },
  slot: {
    name: 'Slot',
    keywords: 'waveguide planar',
    art: box(18, 8, 64, 84, 4) + solid('M46 24H54V76H46Z') + line('M54 50H92') + dot(92, 50)
  },
  bowtie: {
    name: 'Bowtie',
    keywords: 'wideband planar',
    art: solid('M44 46L8 22V70Z') + solid('M56 46L92 22V70Z') + line(`M44 46V60M56 46V60M50 60V95M44 60H56${base}`)
  },
  biconical: {
    name: 'Biconical',
    keywords: 'wideband emc',
    art:
      shape('M46 44L12 20V68Z') + shape('M54 44L88 20V68Z') +
      '<ellipse cx="12" cy="44" rx="5" ry="24" fill="%FILL%"/><ellipse cx="88" cy="44" rx="5" ry="24" fill="%FILL%"/>' +
      line(`M50 44V95${base}`) + circle(50, 44, 4)
  },
  discone: {
    name: 'Discone',
    keywords: 'wideband scanner omni',
    art:
      '<ellipse cx="50" cy="16" rx="28" ry="6" fill="%FILL%"/>' +
      line(`M50 22V26M50 26L16 76M50 26L32 82M50 26L68 82M50 26L84 76M50 26V95${base}`) +
      '<ellipse cx="50" cy="76" rx="34" ry="7"/>'
  },
  helical: {
    name: 'Helical',
    keywords: 'helix circular axial',
    art: box(10, 18, 6, 64, 1) + line(`M16 50H22${helix}`) + line('M2 50H10') + dot(3, 50)
  },
  spiral: {
    name: 'Spiral',
    keywords: 'wideband circular',
    art: circle(50, 50, 43) + line(spiralArm(0) + spiralArm(Math.PI))
  },
  vivaldi: {
    name: 'Vivaldi',
    keywords: 'tapered slot wideband',
    art: shape('M12 10H88C78 40 56 48 34 48A5 5 0 1 0 34 52C56 52 78 60 88 90H12Z') + line('M24 90V62')
  },
  fractal: {
    name: 'Fractal',
    keywords: 'sierpinski multiband',
    art: `<g transform="rotate(180 50 44)">${solid(sierpinski(10, 78, 80, 3))}</g>` + line('M50 79V90M22 90H78')
  },
  'dielectric-lens': {
    name: 'Dielectric lens',
    keywords: 'microwave focus',
    art:
      shape('M6 42H18L30 32V68L18 58H6Z') + shape('M58 10C78 34 78 66 58 90C50 66 50 34 58 10Z') +
      thin('M32 50H96M32 48L56 28H96M32 52L56 72H96')
  },
  'phased-array': {
    name: 'Phased array',
    keywords: 'beam steering esa',
    art:
      row(5, (i) => {
        const x = 14 + i * 18
        return line(`M${x - 6} 12L${x} 22L${x + 6} 12M${x} 22V38M${x} 50V66`) + circle(x, 44, 6) + line(`M${x - 6} 51L${x + 7} 36`)
      }) + line('M14 66H86M50 66V92') + dot(50, 92)
  },
  aesa: {
    name: 'AESA panel',
    keywords: 'active electronically scanned array radar',
    art: box(8, 8, 84, 84, 4) + row(25, (i) => dot(20 + (i % 5) * 15, 20 + Math.floor(i / 5) * 15, 3.5))
  },
  sector: {
    name: 'Sector panel',
    keywords: 'cellular base station',
    art: line('M74 4V96M56 22H74M56 62H74') + box(28, 6, 28, 72, 6) + line('M42 18V28M42 36V46M42 54V64M42 78V96')
  },
  'df-array': {
    name: 'Direction-finding array',
    keywords: 'adcock circular df',
    art:
      '<ellipse cx="50" cy="66" rx="42" ry="16" fill="%FILL%"/>' +
      line('M50 50V14M10 62V26M90 62V26M26 79V43M74 79V43M50 82V95' + base) +
      dot(50, 14) + dot(10, 26) + dot(90, 26) + dot(26, 43) + dot(74, 43)
  }
}

export const antennaItems: SymbolItem[] = Object.entries(antennas).map(([key, { name, keywords, art }]) => ({
  id: `antenna/${key}`,
  name,
  category: 'Antennas',
  keywords: `antenna ${keywords ?? ''}`,
  size: 100,
  art
}))
