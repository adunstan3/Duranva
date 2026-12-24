import { addAsset } from '../../../src/renderer/src/document/assets'
import type { LinkType, Point, Scene } from '../../../src/renderer/src/scene/model'
import { markings } from '../../../src/renderer/src/scene/settings'
import { colours, paints, Sheet, type Patch } from './sheet'

/** The kinds of drawing that a small radio and radar company makes. Each one takes what's in it, and draws it. */
type Drawn = Scene | Promise<Scene>
export type Make = () => Drawn

const start = (title: string, draw: (sheet: Sheet) => void): Scene => {
  const sheet = new Sheet()
  sheet.title(title)
  draw(sheet)
  return sheet.scene()
}
const paint = (i: number) => paints[i % paints.length]!

/** Gives a drawing a classification, and some of its sections one of their own. */
export const classified = (text: string, make: Make, sections: Readonly<Record<string, string>> = {}): Make => async () => {
  const marking = (each: string) => markings.find((m) => m.text === each)!
  const scene = await make()
  const elements = Object.fromEntries(Object.entries(scene.elements).map(([id, element]) => [id, element.kind === 'section' && sections[element.name] ? { ...element, marking: marking(sections[element.name]!) } : element]))
  return { ...scene, elements, settings: { ...scene.settings, marking: marking(text) } }
}

/** Boxes in rows, joined by arrows that stay attached. Links are pairs of names, with an optional label. */
export const blocks = (title: string, rows: readonly (readonly string[])[], links: readonly (readonly [string, string, string?])[]): Make => () =>
  start(title, (sheet) => {
    const widest = Math.max(...rows.map((row) => row.length))
    const boxes = new Map(
      rows.flatMap((row, down) => {
        const indent = ((widest - row.length) * 290) / 2
        return row.map((name, across) => [name, sheet.box(name, indent + across * 290, down * 170, 190, 80, paint(down))] as const)
      })
    )
    for (const [from, to, text = ''] of links) sheet.link(boxes.get(from)!, boxes.get(to)!, { text, route: 'elbow' })
    sheet.tip('Try this: drag a box. Its arrows stay attached and find their way round.', widest * 290 + 20, 0)
  })

/** Steps from top to bottom. One that ends in a question mark is a decision, with what happens on a no after a bar. */
export const flow = (title: string, steps: readonly string[]): Make => () =>
  start(title, (sheet) => {
    let before: ReturnType<Sheet['box']> | null = null
    steps.forEach((step, i) => {
      const [text, otherwise] = step.split('|') as [string, string?]
      const isEnd = i === 0 || i === steps.length - 1
      const y = i * 150
      const shape = otherwise
        ? sheet.add('diamond', 180, y - 10, 300, 124, { ...paints[2], text, strokeWidth: 2, fontSize: 17 }, 'decision')
        : isEnd
          ? sheet.box(text, 210, y, 240, 80, { ...paints[1], cornerRadius: 40 })
          : sheet.box(text, 210, y, 240, 80)
      if (before) sheet.link(before, shape, { text: before.kind === 'diamond' ? 'Yes' : '' })
      if (otherwise) sheet.link(shape, sheet.box(otherwise, 620, y + 6, 230, 90, paints[4]), { text: 'No' })
      before = shape
    })
    sheet.tip('Try this: select everything and choose Tidy up in the Tools menu.', 920, 0)
  })

interface Site {
  readonly name: string
  readonly at: readonly [x: number, y: number]
  readonly range: number
  readonly kind?: 'beam' | 'area' | 'rings' | 'jamming'
  readonly towards?: number
  readonly symbol?: string
}

/** Antennas on a map, with what they reach, in layers that can be hidden. */
export const coverage = (title: string, sites: readonly Site[], terrain: readonly (readonly [string, number, number, string?])[], links: readonly (readonly [string, string, LinkType, string?])[] = []): Make => () =>
  start(title, (sheet) => {
    sheet.layer('Terrain', () => {
      sheet.add('rectangle', -40, 0, 1240, 760, { fill: '#F3F1E7', stroke: '#C9C4AE', strokeWidth: 2, name: 'Map', locked: true })
      for (const [symbol, x, y, name = ''] of terrain) sheet.symbol(`terrain/${symbol}`, x, y, 130, name, { stroke: '#7B8C6A', fill: '#DDE5CF' })
    })
    sheet.layer('Coverage', () => {
      for (const { at: [x, y], range, kind = 'area', towards = 0 } of sites) sheet.coverage(kind, x, y, range, { rotation: towards, ...(kind === 'jamming' ? {} : { opacity: 0.8 }) })
    })
    const places = new Map<string, ReturnType<Sheet['box']>>()
    sheet.layer('Sites', () => {
      for (const { name, at: [x, y], symbol = 'radio/search-radar', kind } of sites) places.set(name, sheet.symbol(symbol, x, y, 60, name, { fill: '#FFFFFF', ...(kind === 'jamming' ? { stroke: colours.red } : {}) }))
    })
    sheet.layer('Links', () => {
      for (const [from, to, link, text = ''] of links) sheet.link(places.get(from)!, places.get(to)!, { link, text, endHead: 'none' })
    })
    sheet.tip('Try this: open Layers and hide the Coverage set. Then drag the handle of a beam to turn it.', 1230, 0)
  })

type Node = readonly [name: string, symbol: string, x: number, y: number]

/** Equipment joined by radio, radar, wired or jammed links. */
export const network = (title: string, nodes: readonly Node[], links: readonly (readonly [string, string, LinkType, string?])[]): Make => () =>
  start(title, (sheet) => {
    const placed = new Map(nodes.map(([name, symbol, x, y]) => [name, sheet.symbol(symbol, x * 220 + 60, y * 190 + 60, 90, name)]))
    for (const [from, to, link, text = ''] of links) sheet.link(placed.get(from)!, placed.get(to)!, { link, text, endHead: 'none' })
    const right = Math.max(...nodes.map(([, , x]) => x)) * 220 + 220
    sheet.tip('Try this: select a link and change what kind it is in the bar at the top. Tools also has a legend.', right, 0)
  })

/** People or parts under each other. Each line is a name, with the one above it after a colon. */
export const tree = (title: string, lines: readonly string[]): Make => () =>
  start(title, (sheet) => {
    const items = lines.map((line) => line.split(':') as [string, string?])
    const width = (name: string): number => Math.max(1, items.filter(([, above]) => above === name).reduce((sum, [child]) => sum + width(child), 0))
    const place = (name: string, left: number, depth: number): ReturnType<Sheet['box']> => {
      const box = sheet.box(name.replace('/', '\n'), (left + width(name) / 2) * 220 - 95, depth * 150, 190, 84, { ...paint(depth), fontSize: 16 })
      let from = left
      for (const [child] of items.filter(([, above]) => above === name)) {
        sheet.link(box, place(child, from, depth + 1), { route: 'elbow', endHead: 'none' }, true)
        from += width(child)
      }
      return box
    }
    const top = items.find(([, above]) => !above)![0]
    place(top, 0, 0)
    sheet.tip('Try this: double-click a box to change its text. Drag from the edge of a box to add one that is joined to it.', width(top) * 220 + 20, 0)
  })

/** Work planned over time. Each task is a name, the column where it starts, how many it takes, and who does it. */
export const plan = (title: string, columns: readonly string[], tasks: readonly (readonly [string, number, number, string])[], milestones: readonly (readonly [string, number])[] = []): Make => () =>
  start(title, (sheet) => {
    const [left, step] = [230, 120]
    const people = [...new Set(tasks.map(([, , , person]) => person))]
    columns.forEach((name, i) => {
      sheet.add('rectangle', left + i * step, 0, step, 60 + tasks.length * 56 + 40, { fill: i % 2 ? '#FFFFFF' : colours.mist, strokeWidth: 0, locked: true, name: `Column ${name}` })
      sheet.text(name, left + i * step, 14, step, 18, { align: 'center', bold: true })
    })
    tasks.forEach(([name, from, length, person], row) => {
      const y = 60 + row * 56
      sheet.text(name, 0, y + 10, left - 14, 17)
      sheet.box(person, left + from * step + 4, y + 4, length * step - 8, 40, { ...paint(people.indexOf(person)), cornerRadius: 8, fontSize: 15 })
    })
    milestones.forEach(([name, at]) => {
      const y = 60 + tasks.length * 56
      sheet.add('diamond', left + at * step - 14, y + 4, 28, 28, { fill: colours.amber, stroke: '#B07A00', strokeWidth: 2 }, 'milestone')
      sheet.text(name, left + at * step - 80, y + 46, 160, 15, { align: 'center' })
    })
    sheet.tip('Try this: drag the edge of a bar to make a task longer. It snaps to the others.', left + columns.length * step + 30, 0)
  })

export const table = (title: string, cells: readonly (readonly string[])[], remark: string): Make => () =>
  start(title, (sheet) => {
    const width = cells[0]!.length * 180
    const { height } = sheet.table(cells, 0, 0, width)
    sheet.text(remark, 0, height + 24, width, 17, { italic: true, textColor: colours.grey })
    sheet.tip('Try this: click in a cell and press Tab to move on. You can also paste cells from Excel.', width + 30, 0)
  })

type Room = readonly [name: string, x: number, y: number, width: number, height: number]

/** Rooms and what's in them. One square is a metre. */
export const floor = (title: string, rooms: readonly Room[], items: readonly (readonly [string, number, number, string?])[]): Make => () =>
  start(title, (sheet) => {
    const metre = 60
    rooms.forEach(([name, x, y, width, height], i) => sheet.add('rectangle', x * metre, y * metre, width * metre, height * metre, { fill: ['#FFFFFF', '#F6F8FA', '#F3F6EF'][i % 3]!, stroke: '#333333', strokeWidth: 5, text: name, verticalAlign: 'top', fontSize: 17, bold: true, name }))
    for (const [symbol, x, y, name = ''] of items) sheet.symbol(symbol, x * metre, y * metre, 54, name, { fontSize: 13 })
    const [right, bottom] = [Math.max(...rooms.map(([, x, , width]) => x + width)), Math.max(...rooms.map(([, , y, , height]) => y + height))]
    sheet.line([{ x: 0, y: bottom * metre + 40 }, { x: right * metre, y: bottom * metre + 40 }], { text: `${right} m`, startHead: 'bar', endHead: 'bar' })
    sheet.tip('Try this: find more furniture and equipment in the Library, and drag it into a room.', right * metre + 40, 0)
  })

/** Equipment in a cabinet, from top to bottom, with how many units each takes. */
export const rack = (title: string, units: readonly (readonly [string, number])[], remarks: readonly string[]): Make => () =>
  start(title, (sheet) => {
    const unit = 34
    const total = units.reduce((sum, [, height]) => sum + height, 0)
    sheet.add('rectangle', 0, 0, 440, total * unit + 40, { fill: '#2B3138', strokeWidth: 0, cornerRadius: 6, name: 'Cabinet' })
    let y = 20
    units.forEach(([name, height], i) => {
      const isEmpty = name === 'Spare'
      sheet.box(name, 30, y + 2, 380, height * unit - 4, { ...(isEmpty ? { fill: '#3A424B', stroke: '#56606B', textColor: '#C9D1D9', strokeStyle: 'dashed' } : paint(i)), cornerRadius: 3, fontSize: 16 })
      sheet.text(`${height}U`, 452, y + (height * unit) / 2 - 10, 50, 15, { textColor: colours.grey })
      y += height * unit
    })
    sheet.text(remarks.join('\n'), 540, 0, 380, 18, { list: 'bullet' })
    sheet.tip('Try this: select a unit and press Ctrl+D to copy it.', 960, 0)
  })

interface Slide {
  readonly title: string
  readonly points: readonly string[]
  readonly symbol?: string
}

/** A presentation, with a master that repeats the title and page numbers. */
export const slides = (all: readonly Slide[]): Make => () => {
  const sheet = new Sheet()
  const master = sheet.master('Company slide', 'slide', 0, -840)
  all.forEach(({ title, points, symbol }, i) => {
    const x = i * 1360
    sheet.page(title, 'slide', x, 0, () => {
      sheet.text(points.join('\n'), x + 60, 180, symbol ? 760 : 1120, 30, { list: 'bullet' })
      if (symbol) sheet.symbol(symbol, x + 1040, 380, 280, '', { stroke: colours.blue })
    }, { master })
  })
  sheet.tip('Try this: press F5 to present. The title and page numbers come from the master page above.', 0, -1010, 260)
  return sheet.scene()
}

/** Cards in columns. */
export const board = (title: string, columns: Readonly<Record<string, readonly string[]>>): Make => () =>
  start(title, (sheet) => {
    const longest = Math.max(...Object.values(columns).map((cards) => cards.length))
    Object.entries(columns).forEach(([name, cards], i) => {
      const x = i * 300
      sheet.section(name, x, 0, 270, longest * 116 + 70, () => {
        cards.forEach((card, row) => sheet.box(card, x + 18, 44 + row * 116, 234, 100, { ...paint(i), align: 'left', fontSize: 16 }))
      }, { fill: '#F7F8FA' })
    })
    sheet.tip('Try this: drag a card to another column. It moves along with that section from then on.', Object.keys(columns).length * 300 + 10, 0)
  })

/** Sticky notes around topics. */
export const ideas = (question: string, topics: Readonly<Record<string, readonly string[]>>): Make => () =>
  start(question, (sheet) => {
    const fills = ['#FFE98A', '#BFE3FF', '#C9F0C4', '#FFD0D8']
    Object.entries(topics).forEach(([topic, notes], i) => {
      const [left, top] = [(i % 2) * 640, Math.floor(i / 2) * 250]
      sheet.text(topic, left, top, 580, 24, { bold: true })
      notes.forEach((note, n) => sheet.add('note', left + (n % 3) * 195, top + 46 + Math.floor(n / 3) * 165, 180, 150, { text: note, fill: fills[i % fills.length]!, rotation: [359, 1, 0][n % 3]! }))
    })
    sheet.tip('Try this: circle the best ideas with the pen or the highlighter.', 1290, 0)
  })

/** Bars with their values, made of ordinary shapes. */
export const bars = (title: string, unit: string, values: readonly (readonly [string, number])[], limit?: readonly [string, number]): Make => () =>
  start(title, (sheet) => {
    const [height, step] = [380, 130]
    const most = Math.max(...values.map(([, value]) => value), limit?.[1] ?? 0) * 1.1
    const right = values.length * step + 40
    const at = (value: number) => height - (value / most) * height
    sheet.line([{ x: 0, y: 0 }, { x: 0, y: height }, { x: right, y: height }], { stroke: '#333333' })
    sheet.text(unit, 12, -6, 300, 15, { textColor: colours.grey })
    values.forEach(([name, value], i) => {
      const isOver = limit && value > limit[1]
      sheet.add('rectangle', 40 + i * step, at(value), 80, height - at(value), { fill: isOver ? colours.red : colours.blue, name })
      sheet.text(String(value), 20 + i * step, at(value) - 26, 120, 18, { align: 'center', bold: true })
      sheet.text(name, 18 + i * step, height + 12, 124, 15, { align: 'center' })
    })
    if (limit) {
      sheet.line([{ x: 0, y: at(limit[1]) }, { x: right, y: at(limit[1]) }], { stroke: colours.red, strokeStyle: 'dashed' })
      sheet.text(limit[0], right + 8, at(limit[1]) - 10, 160, 16, { textColor: colours.red })
    }
    sheet.tip('Try this: select the bars and use Align to space them evenly.', right + 200, 0)
  })

/** The ground between two masts, seen from the side. Heights are in metres. */
export const profile = (title: string, heights: readonly number[], from: readonly [string, number], to: readonly [string, number], distance: string): Make => () =>
  start(title, (sheet) => {
    const [width, base] = [1100, 420]
    const highest = Math.max(...heights, heights[0]! + from[1], heights.at(-1)! + to[1])
    const y = (metres: number) => base - (metres / highest) * 340
    const ground = heights.map((height, i): Point => ({ x: (i / (heights.length - 1)) * width, y: y(height) }))
    const [near, far] = [{ x: 0, y: y(heights[0]! + from[1]) }, { x: width, y: y(heights.at(-1)! + to[1]) }]
    sheet.trace([...ground, { x: width, y: base + 40 }, { x: 0, y: base + 40 }], true, { fill: '#D9C9A3', stroke: '#8A744A', name: 'Ground' })
    sheet.line([ground[0]!, near], { stroke: '#333333', strokeWidth: 5 })
    sheet.line([ground.at(-1)!, far], { stroke: '#333333', strokeWidth: 5 })
    const isClear = ground.every((point) => point.y > near.y + ((far.y - near.y) * point.x) / width)
    sheet.line([near, far], { link: isClear ? 'radio' : 'jammed', stroke: isClear ? colours.green : colours.red, text: isClear ? 'Clear line of sight' : 'The ridge is in the way' })
    sheet.text(`${from[0]}\n${from[1]} m mast`, -20, base + 60, 220, 17)
    sheet.text(`${to[0]}\n${to[1]} m mast`, width - 200, base + 60, 220, 17, { align: 'right' })
    sheet.line([{ x: 230, y: base + 80 }, { x: width - 230, y: base + 80 }], { startHead: 'triangle', endHead: 'triangle', text: distance })
    sheet.tip('Try this: double-click the ground to move its points, and see where the link gets blocked.', width + 60, 0)
  })

/** How strongly an antenna sends in each direction, on a round chart. Lobes are an angle, a strength up to 1 and a width. */
export const pattern = (title: string, symbol: string, lobes: readonly (readonly [number, number, number])[], facts: readonly string[]): Make => () =>
  start(title, (sheet) => {
    const [centre, radius] = [260, 240]
    sheet.coverage('rings', centre, centre, radius, { stroke: '#B8C2CC', strokeWidth: 1, rings: 4, name: 'Scale' })
    const points = Array.from({ length: 180 }, (_, i): Point => {
      const angle = i * 2
      const strength = lobes.reduce((most, [at, peak, width]) => {
        const away = Math.abs(((angle - at + 540) % 360) - 180)
        return away < width ? Math.max(most, peak * Math.cos((away / width) * (Math.PI / 2)) ** 0.7) : most
      }, 0.03)
      const turn = (angle * Math.PI) / 180
      return { x: centre + Math.sin(turn) * strength * radius, y: centre - Math.cos(turn) * strength * radius }
    })
    sheet.trace(points, true, { fill: colours.sky, stroke: colours.blue, strokeWidth: 3, opacity: 0.85, name: 'Pattern' })
    for (const [text, x, y] of [['0°', centre - 30, -8], ['90°', 512, centre - 10], ['180°', centre - 30, 510], ['270°', -50, centre - 10]] as const) sheet.text(text, x, y, 60, 15, { align: 'center', textColor: colours.grey })
    sheet.symbol(symbol, 700, 90, 150)
    sheet.text(facts.join('\n'), 620, 210, 360, 20, { list: 'bullet' })
    sheet.tip('Try this: copy the pattern into another drawing, where it stays a shape that you can edit.', 1010, 0)
  })

/** A page to print, with numbered steps. */
export const guide = (title: string, intro: string, steps: readonly string[], symbols: readonly string[]): Make => () => {
  const sheet = new Sheet()
  sheet.page(title, 'letter-portrait', 0, 0, () => {
    sheet.add('rectangle', 0, 22, 816, 120, { fill: colours.blue, name: 'Banner' })
    sheet.text(title, 50, 58, 716, 38, { bold: true, textColor: '#FFFFFF' })
    sheet.text(intro, 50, 170, 716, 19)
    steps.forEach((step, i) => {
      const y = 260 + i * 88
      sheet.add('ellipse', 50, y, 48, 48, { fill: colours.amber, text: String(i + 1), bold: true, fontSize: 22 }, 'number')
      sheet.text(step, 118, y + 10, 460, 20)
    })
    symbols.forEach((symbol, i) => sheet.symbol(symbol, 690, 310 + i * 180, 120))
  })
  sheet.tip('Try this: press Ctrl+E to print this page or save it as a PDF.', 850, 0)
  return sheet.scene()
}

/** What a screen of an app should look like. */
export const screen = (title: string, menu: readonly string[], panels: readonly string[], action: string): Make => () =>
  start(title, (sheet) => {
    sheet.add('rectangle', 0, 0, 1000, 620, { fill: '#FFFFFF', stroke: '#333333', strokeWidth: 3, cornerRadius: 14, name: 'Window' })
    sheet.add('rectangle', 0, 0, 1000, 54, { fill: '#0B2B45', text: title, textColor: '#FFFFFF', bold: true, name: 'Top bar' })
    menu.forEach((name, i) => sheet.box(name, 20, 76 + i * 58, 180, 46, { ...(i === 0 ? paints[0] : { fill: colours.mist, stroke: colours.mist }), fontSize: 16, cornerRadius: 6 }))
    panels.forEach((name, i) => sheet.add('rectangle', 230 + (i % 2) * 380, 76 + Math.floor(i / 2) * 230, 360, 210, { fill: '#F7F8FA', stroke: '#C5CCD3', strokeWidth: 1, cornerRadius: 8, text: name, verticalAlign: 'top', fontSize: 17, name }))
    sheet.box(action, 800, 550, 170, 48, { fill: colours.blue, stroke: colours.blue, textColor: '#FFFFFF', bold: true })
    sheet.line([{ x: 1130, y: 470 }, { x: 975, y: 565 }], { route: 'curved', stroke: colours.red, endHead: 'triangle' })
    sheet.text('Should this always be in reach?', 1070, 420, 220, 18, { textColor: colours.red, italic: true })
    sheet.tip('Try this: right-click a panel and add a comment for someone on the team.', 1070, 0)
  })

/** Part of the radio spectrum, in MHz. Each use has a name and where it starts and stops. */
export const spectrum = (title: string, range: readonly [number, number], uses: readonly (readonly [string, number, number])[]): Make => () =>
  start(title, (sheet) => {
    const width = 1100
    const x = (frequency: number) => ((frequency - range[0]) / (range[1] - range[0])) * width
    uses.forEach(([name, from, to], i) => {
      const y = 20 + (i % 3) * 100
      sheet.add('rectangle', x(from), y, Math.max(8, x(to) - x(from)), 80, { ...paint(i), strokeWidth: 2, name })
      const isNarrow = x(to) - x(from) < 150
      sheet.text(`${name}\n${from}–${to} MHz`, isNarrow ? x(to) + 8 : x(from) + 8, y + 20, 170, 15)
    })
    sheet.line([{ x: 0, y: 330 }, { x: width, y: 330 }], { stroke: '#333333', endHead: 'triangle' })
    for (let i = 0; i <= 5; i++) {
      const frequency = range[0] + ((range[1] - range[0]) * i) / 5
      sheet.line([{ x: x(frequency), y: 324 }, { x: x(frequency), y: 336 }], { stroke: '#333333' })
      sheet.text(String(Math.round(frequency)), x(frequency) - 40, 344, 80, 15, { align: 'center' })
    }
    sheet.tip('Try this: use Find (Ctrl+F) to look for a use of the band.', width + 60, 0)
  })

/** Who says what to whom, from top to bottom. */
export const messages = (title: string, lanes: readonly string[], steps: readonly (readonly [from: number, to: number, text: string])[]): Make => () =>
  start(title, (sheet) => {
    const step = 280
    const bottom = 130 + steps.length * 64
    lanes.forEach((name, i) => {
      sheet.box(name, i * step, 0, 190, 60, paint(i))
      sheet.line([{ x: i * step + 95, y: 60 }, { x: i * step + 95, y: bottom }], { strokeStyle: 'dashed', stroke: colours.grey })
    })
    steps.forEach(([from, to, text], i) => {
      const y = 120 + i * 64
      sheet.line([{ x: from * step + 95, y }, { x: to * step + 95, y }], { endHead: 'triangle', stroke: from < to ? colours.blue : colours.green, text, fontSize: 15 })
    })
    sheet.tip('Try this: hold Shift while dragging the end of an arrow to keep it straight.', lanes.length * step + 10, 0)
  })

/** Risks by how likely they are and how much they matter, each from 1 to 5. */
export const risks = (title: string, all: readonly (readonly [string, number, number])[]): Make => () =>
  start(title, (sheet) => {
    const size = 110
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 5; column++) {
        const score = (5 - row) * (column + 1)
        sheet.add('rectangle', column * size, row * size, size, size, { fill: score >= 15 ? '#EF9A9A' : score >= 8 ? '#FFE08A' : '#BFE3C0', stroke: '#FFFFFF', strokeWidth: 3, locked: true, name: `${5 - row} by ${column + 1}` })
      }
    }
    sheet.text('How much it matters →', 0, 562, 550, 18, { align: 'center' })
    sheet.text('How likely it is →', -305, 266, 550, 18, { align: 'center', rotation: 270 })
    const taken = new Map<number, number>()
    all.forEach(([, likely, matters], i) => {
      const cell = likely * 10 + matters
      const place = taken.get(cell) ?? 0
      taken.set(cell, place + 1)
      sheet.add('ellipse', (matters - 1) * size + 12 + (place % 2) * 46, (5 - likely) * size + 12 + Math.floor(place / 2) * 46, 42, 42, { fill: '#0B2B45', text: String(i + 1), textColor: '#FFFFFF', bold: true, fontSize: 17 }, 'risk')
    })
    sheet.text(all.map(([name]) => name).join('\n'), 600, 10, 460, 19, { list: 'number' })
    sheet.tip('Try this: drag a number to another square. The squares are locked, so they stay put.', 1100, 0)
  })

/** A picture from the air with marks on it. */
export const photo = (title: string, seed: number, marks: readonly (readonly [string, number, number])[]): Make => async () => {
  const sheet = new Sheet()
  sheet.title(title)
  const asset = await addAsset(new TextEncoder().encode(landscape(seed)))
  sheet.add('image', 0, 0, 960, 600, { asset, locked: true, name: 'Picture from the air' })
  marks.forEach(([name, x, y], i) => {
    const label = sheet.box(name, 1010, 20 + i * 100, 230, 64, { ...paints[2], fontSize: 17 })
    const spot = sheet.add('ellipse', x - 34, y - 34, 68, 68, { fill: 'transparent', stroke: colours.red, strokeWidth: 5, name: `Mark on ${name}` })
    sheet.link(label, spot, { stroke: colours.red, route: 'curved' })
  })
  sheet.trace(Array.from({ length: 24 }, (_, i) => ({ x: 120 + i * 26, y: 470 + Math.sin(i / 3 + seed) * 22 })), false, { stroke: colours.amber, strokeWidth: 16, opacity: 0.5, isHighlight: true, name: 'Highlight 1' })
  sheet.tip('Try this: unlock the picture in Layers. Then crop it, flip it or remove its background with the bar at the top.', 1010, 40 + marks.length * 100)
  return sheet.scene()
}

/** Made-up fields, a road and some buildings, so that no real place is shown. */
function landscape(seed: number): string {
  let state = seed * 7919 + 1
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647
  const greens = ['#7E9B5B', '#93AC6B', '#A9B97A', '#6D8A50', '#B9B37C']
  const fields = Array.from({ length: 24 }, (_, i) => `<rect x="${(i % 6) * 162 - 6}" y="${Math.floor(i / 6) * 152 - 4}" width="${156 + random() * 12}" height="${146 + random() * 10}" fill="${greens[Math.floor(random() * greens.length)]}"/>`)
  const trees = Array.from({ length: 60 }, () => `<circle cx="${random() * 960}" cy="${random() * 600}" r="${6 + random() * 12}" fill="#4B6B3A"/>`)
  const houses = Array.from({ length: 9 }, () => `<rect x="${200 + random() * 560}" y="${140 + random() * 300}" width="${26 + random() * 34}" height="${20 + random() * 26}" fill="#C9C2B8" stroke="#8F877B" stroke-width="3"/>`)
  const bend = 200 + random() * 200
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">${fields.join('')}<path d="M-10 ${bend}C300 ${bend - 140} 520 ${bend + 220} 970 ${bend + 60}" stroke="#D8D3C5" stroke-width="22" fill="none"/>${trees.join('')}${houses.join('')}</svg>`
}

/** An exercise on a map, with the official symbols. */
export const exercise = (title: string, units: readonly (readonly [string, string, number, number])[], phases: readonly (readonly [string, readonly Point[]])[], area: Patch = {}): Make => () =>
  start(title, (sheet) => {
    sheet.add('rectangle', -40, 0, 1180, 700, { fill: '#EEF1E6', stroke: '#C9C4AE', strokeWidth: 2, locked: true, name: 'Map', ...area })
    for (const [symbol, x, y] of [['mountains', 220, 140], ['forest', 520, 560], ['river', 760, 330], ['forest', 1000, 150]] as const) sheet.symbol(`terrain/${symbol}`, x, y, 150, '', { stroke: '#8FA07C', fill: '#DDE5CF' })
    phases.forEach(([name, points], i) => sheet.line(points, { route: 'curved', endHead: 'triangle', strokeWidth: 6, stroke: [colours.blue, colours.green, colours.violet][i % 3]!, text: name }))
    for (const [symbol, name, x, y] of units) sheet.symbol(symbol, x, y, 74, name)
    sheet.tip('Try this: look for military symbols in the Library. Choose a side and a size there, then drag one in.', 1170, 0)
  })
