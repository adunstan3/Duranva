import { solveArrow } from '../arrows/solve'
import { createElement } from '../scene/defaults'
import { emptyScene, type ElementKind, type ElementPatch, type Point, type Scene, type SceneElement } from '../scene/model'
import { completePatch } from '../text/layout'

/** A first draft of a common kind of diagram, made of ordinary shapes and arrows that stay attached. */
export interface WorkTemplate {
  readonly id: string
  readonly name: string
  readonly keywords: string
  /** Its parts from back to front. */
  readonly parts: () => SceneElement[]
}

/** Marks one of these being dragged to the canvas. */
export const workPrefix = 'work/'

const [ink, blue, pale, light, line] = ['#1F2933', '#084A79', '#C1D2DE', '#EDF2F5', '#9FB1BE']
const [green, amber, red, white] = ['#A9D3A7', '#F5D36B', '#E58B7B', '#FFFFFF']

const make = (kind: ElementKind, x: number, y: number, width: number, height: number, patch: ElementPatch): SceneElement => {
  const blank = { ...createElement(kind, { x, y, width, height }, (patch.text ?? '').split('\n')[0] || undefined), ...patch }
  return { ...blank, ...completePatch(blank, {}) }
}
const box = (x: number, y: number, width: number, height: number, text: string, patch: ElementPatch = {}) =>
  make('rectangle', x, y, width, height, { text, fill: pale, stroke: blue, strokeWidth: 2, cornerRadius: 6, fontSize: 16, textColor: ink, ...patch })
const pill = (x: number, y: number, width: number, height: number, text: string, patch: ElementPatch = {}) => box(x, y, width, height, text, { cornerRadius: height / 2, ...patch })
const area = (x: number, y: number, width: number, height: number, fill: string, patch: ElementPatch = {}) => box(x, y, width, height, '', { fill, strokeWidth: 0, cornerRadius: 0, name: 'Background', ...patch })
/** Words in a box that doesn't show, which keeps them in its middle. */
const words = (x: number, y: number, width: number, height: number, text: string, patch: ElementPatch = {}) => box(x, y, width, height, text, { fill: 'transparent', strokeWidth: 0, ...patch })
const heading = (x: number, y: number, width: number, height: number, text: string, patch: ElementPatch = {}) => box(x, y, width, height, text, { fill: blue, strokeWidth: 0, cornerRadius: 0, textColor: white, bold: true, ...patch })
const table = (x: number, y: number, width: number, height: number, cells: readonly (readonly string[])[], patch: ElementPatch = {}) =>
  make('table', x, y, width, height, { cells, stroke: blue, strokeWidth: 1, fontSize: 15, textColor: ink, name: cells[0]![0], ...patch })

const sides = { left: { x: 0, y: 0.5 }, right: { x: 1, y: 0.5 }, top: { x: 0.5, y: 0 }, bottom: { x: 0.5, y: 1 } } as const
type End = readonly [SceneElement, keyof typeof sides | Point]
/** An arrow that stays with the shapes at both ends. */
function join([from, start]: End, [to, end]: End, text = '', patch: ElementPatch = {}): SceneElement {
  const at = (place: keyof typeof sides | Point) => (typeof place === 'string' ? sides[place] : place)
  const arrow = {
    ...createElement('arrow', { x: 0, y: 0, width: 0, height: 0 }, text || 'Arrow'),
    text, stroke: ink, strokeWidth: 2, fontSize: 14, textColor: ink, ...patch,
    startAttachment: { id: from.id, ...at(start) },
    endAttachment: { id: to.id, ...at(end) }
  }
  return { ...arrow, ...solveArrow(arrow, (id) => [from, to].find((each) => each.id === id)) }
}
function stroke(from: Point, to: Point, patch: ElementPatch = {}): SceneElement {
  const arrow = { ...createElement('arrow', { x: 0, y: 0, width: 0, height: 0 }, 'Line'), points: [from, to], stroke: line, strokeWidth: 1, endHead: 'none' as const, ...patch }
  return { ...arrow, ...solveArrow(arrow, () => undefined) }
}
const elbow = { route: 'elbow' } as const

function gantt(): SceneElement[] {
  const [left, week, row, top] = [200, 60, 40, 40]
  const weeks = Array.from({ length: 12 }, (_, i) => i)
  const tasks = [
    ['Requirements', 0, 2, green],
    ['Design', 1.5, 3, green],
    ['Build', 4, 5, blue],
    ['Test', 7, 3, pale],
    ['Training', 8, 2.5, pale]
  ] as const
  const right = left + weeks.length * week
  const bottom = top + (tasks.length + 1) * row
  return [
    area(0, top, right, bottom - top, white),
    ...tasks.flatMap((_, i) => (i % 2 ? [] : [area(0, top + i * row, right, row, light)])),
    heading(0, 0, left, top, 'Task'),
    ...weeks.map((i) => heading(left + i * week, 0, week, top, `W${i + 1}`, { fontSize: 14 })),
    ...weeks.map((i) => stroke({ x: left + i * week, y: top }, { x: left + i * week, y: bottom })),
    ...[...tasks.map(([name]) => name), 'Release'].map((name, i) => words(0, top + i * row, left, row, name, { align: 'left' })),
    ...tasks.map(([name, from, length, fill], i) => box(left + from * week, top + i * row + 8, length * week, row - 16, '', { fill, strokeWidth: 0, cornerRadius: 4, name: `${name} bar` })),
    make('diamond', left + 11 * week - 12, top + tasks.length * row + 8, 24, 24, { fill: amber, stroke: ink, strokeWidth: 1, name: 'Milestone' }),
    stroke({ x: left + 5.5 * week, y: top }, { x: left + 5.5 * week, y: bottom + 8 }, { stroke: '#C62828', strokeWidth: 2, strokeStyle: 'dashed', name: 'Today' }),
    words(left + 5.5 * week - 40, bottom + 6, 80, 26, 'Today', { textColor: '#C62828', bold: true, fontSize: 14 })
  ]
}

function flowchart(): SceneElement[] {
  const start = pill(120, 0, 160, 50, 'Start', { fill: green })
  const step = box(100, 100, 200, 60, 'Do something')
  const check = make('diamond', 80, 210, 240, 130, { text: 'Did it work?', fill: amber, stroke: blue, strokeWidth: 2, fontSize: 16, textColor: ink })
  const next = box(100, 400, 200, 60, 'Carry on')
  const end = pill(120, 510, 160, 50, 'End', { fill: red })
  const fix = box(430, 245, 200, 60, 'Find out why')
  return [
    start, step, check, next, end, fix,
    join([start, 'bottom'], [step, 'top']),
    join([step, 'bottom'], [check, 'top']),
    join([check, 'bottom'], [next, 'top'], 'Yes'),
    join([next, 'bottom'], [end, 'top']),
    join([check, 'right'], [fix, 'left'], 'No'),
    join([fix, 'top'], [step, 'right'], '', elbow)
  ]
}

function sequence(): SceneElement[] {
  const [apart, bottom] = [240, 480]
  const people = ['User', 'App', 'Server', 'Database'].map((name, i) => box(i * apart, 0, 160, 50, name, { bold: true }))
  const middle = (i: number) => i * apart + 80
  const lifelines = people.map((_, i) => stroke({ x: middle(i), y: 50 }, { x: middle(i), y: bottom }, { stroke: ink, strokeWidth: 2, strokeStyle: 'dashed', name: 'Lifeline' }))
  const busy = ([[90, 370], [100, 350], [160, 230], [220, 60]] as const).map(([y, height], i) => box(middle(i) - 7, y, 14, height, '', { fill: white, cornerRadius: 0, name: 'Busy' }))
  const at = (i: number, y: number, side: 0 | 1): End => [busy[i]!, { x: side, y: (y - busy[i]!.y) / busy[i]!.height }]
  const message = (from: number, to: number, y: number, text: string, isReply = false) => [
    join(at(from, y, from < to ? 1 : 0), at(to, y, from < to ? 0 : 1), '', { name: text, ...(isReply ? { strokeStyle: 'dashed', endHead: 'open' } : {}) }),
    words(Math.min(middle(from), middle(to)) + 10, y - 27, apart - 20, 26, text, { fontSize: 14 })
  ]
  return [
    ...lifelines, ...people, ...busy,
    ...message(0, 1, 120, 'Open the report'),
    ...message(1, 2, 180, 'Ask for the data'),
    ...message(2, 3, 235, 'Look it up'),
    ...message(3, 2, 270, 'Rows', true),
    ...message(2, 1, 370, 'Data', true),
    ...message(1, 0, 430, 'Show the report', true)
  ]
}

function classes(): SceneElement[] {
  const looks = { fontSize: 14 }
  const mission = table(0, 0, 220, 150, [['Mission'], ['name: text\nstart: date'], ['plan()\nfinish()']], looks)
  const vehicle = table(380, 0, 220, 150, [['Vehicle'], ['name: text\nspeed: number'], ['move()\nstop()']], looks)
  const drone = table(240, 280, 220, 130, [['Drone'], ['height: number'], ['takeOff()\nland()']], looks)
  const truck = table(520, 280, 220, 130, [['Truck'], ['load: number'], ['fill()\nunload()']], looks)
  return [
    mission, vehicle, drone, truck,
    join([mission, 'right'], [vehicle, 'left'], 'uses 1..*', { endHead: 'open' }),
    join([drone, 'top'], [vehicle, 'bottom'], '', elbow),
    join([truck, 'top'], [vehicle, 'bottom'], '', elbow)
  ]
}

function states(): SceneElement[] {
  const dot = (x: number, y: number, name: string, patch: ElementPatch) => make('ellipse', x, y, 24, 24, { fill: ink, stroke: ink, name, ...patch })
  const first = dot(0, 23, 'First', {})
  const [draft, review, approved] = ['Draft', 'In review', 'Approved'].map((name, i) => pill(90 + i * 280, 0, 150, 70, name)) as [SceneElement, SceneElement, SceneElement]
  const rejected = pill(370, 190, 150, 70, 'Rejected', { fill: red })
  const last = dot(880, 23, 'Last', { strokeWidth: 6, stroke: line })
  return [
    first, draft, review, approved, rejected, last,
    join([first, 'right'], [draft, 'left']),
    join([draft, 'right'], [review, 'left'], 'send'),
    join([review, 'right'], [approved, 'left'], 'approve'),
    join([review, 'bottom'], [rejected, 'top'], 'reject'),
    join([rejected, 'left'], [draft, 'bottom'], 'change', elbow),
    join([approved, 'right'], [last, 'left'], 'publish')
  ]
}

function database(): SceneElement[] {
  const person = table(0, 0, 240, 132, [['Person', ''], ['id', 'key'], ['name', 'text'], ['email', 'text']])
  const task = table(380, 0, 240, 165, [['Task', ''], ['id', 'key'], ['title', 'text'], ['person', 'Person'], ['project', 'Project']])
  const project = table(760, 0, 240, 132, [['Project', ''], ['id', 'key'], ['name', 'text'], ['deadline', 'date']])
  const many = { startHead: 'bar', endHead: 'open' } as const
  return [person, task, project, join([person, 'right'], [task, { x: 0, y: 66 / 165 }], '1 to many', many), join([project, 'left'], [task, { x: 1, y: 66 / 165 }], '1 to many', many)]
}

function system(): SceneElement[] {
  const layers = ['People use', 'Services', 'Storage'].flatMap((name, i) => [area(0, i * 170, 860, 130, light, { cornerRadius: 8, name: `${name} layer` }), words(10, i * 170, 120, 130, name, { bold: true })])
  const [website, app] = ['Website', 'Desktop app'].map((name, i) => box(230 + i * 280, 35, 180, 60, name)) as [SceneElement, SceneElement]
  const [people, drawings, search] = ['People', 'Drawings', 'Search'].map((name, i) => box(150 + i * 235, 205, 180, 60, name, { fill: white })) as [SceneElement, SceneElement, SceneElement]
  const [data, files] = ['Database', 'Files'].map((name, i) => box(230 + i * 280, 375, 180, 60, name, { fill: green })) as [SceneElement, SceneElement]
  return [
    ...layers, website, app, people, drawings, search, data, files,
    ...([[website, people], [website, drawings], [app, drawings], [app, search], [people, data], [drawings, data], [drawings, files], [search, files]] as const).map(([from, to]) => join([from, 'bottom'], [to, 'top']))
  ]
}

function kanban(): SceneElement[] {
  const columns = [
    ['To do', pale, ['Write the test plan', 'Order the parts', 'Update the manual']],
    ['Doing', amber, ['Build the prototype', 'Fix the login']],
    ['Review', '#CDBFE3', ['Check the drawings']],
    ['Done', green, ['Pick a supplier', 'Agree on the scope']]
  ] as const
  return columns.flatMap(([name, fill, cards], i) => [
    area(i * 230, 0, 210, 380, light, { cornerRadius: 8, name: `${name} column` }),
    box(i * 230 + 10, 10, 190, 40, name, { fill, strokeWidth: 0, bold: true }),
    ...cards.map((card, j) => box(i * 230 + 10, 64 + j * 84, 190, 70, card, { fill: white, stroke: line, strokeWidth: 1, fontSize: 15 }))
  ])
}

function timeline(): SceneElement[] {
  const points = [['January', 'Kick-off'], ['March', 'First version'], ['June', 'Tests with users'], ['September', 'Release'], ['December', 'Review']] as const
  return [
    stroke({ x: 0, y: 130 }, { x: 960, y: 130 }, { stroke: blue, strokeWidth: 5, endHead: 'triangle', name: 'Timeline' }),
    ...points.flatMap(([when, what], i) => {
      const [x, isAbove] = [90 + i * 180, i % 2 === 0]
      const dot = make('ellipse', x - 13, 117, 26, 26, { fill: amber, stroke: blue, strokeWidth: 3, name: `${what} point` })
      const label = box(x - 80, isAbove ? 10 : 190, 160, 60, what)
      return [join([label, isAbove ? 'bottom' : 'top'], [dot, isAbove ? 'top' : 'bottom'], '', { endHead: 'none', stroke: line }), dot, label, words(x - 80, isAbove ? 146 : 82, 160, 28, when, { bold: true, fontSize: 15, textColor: blue })]
    })
  ]
}

function breakdown(): SceneElement[] {
  const project = box(320, 0, 220, 60, 'Project', { fill: blue, textColor: white, bold: true })
  const branches = [['Design', ['Drawings', 'Parts list']], ['Build', ['Hardware', 'Software']], ['Deliver', ['Tests', 'Training']]] as const
  return [
    project,
    ...branches.flatMap(([name, tasks], i) => {
      const branch = box(i * 320, 120, 220, 56, name, { bold: true })
      const boxes = tasks.map((task, j) => box(i * 320 + 40, 206 + j * 70, 180, 50, task, { fill: white }))
      return [branch, ...boxes, join([project, 'bottom'], [branch, 'top'], '', { ...elbow, endHead: 'none' }), ...boxes.map((each) => join([branch, { x: 0.08, y: 1 }], [each, 'left'], '', { ...elbow, endHead: 'none' }))]
    })
  ]
}

function risks(): SceneElement[] {
  const [low, medium, high] = [['Low', green], ['Medium', amber], ['High', red]] as const
  const rows = [['Likely', [medium, high, high]], ['Possible', [low, medium, high]], ['Unlikely', [low, low, medium]]] as const
  return [
    ...rows.flatMap(([name, cells], i) => [
      words(40, i * 90, 110, 90, name, { bold: true }),
      ...cells.map(([text, fill], j) => box(150 + j * 160, i * 90, 160, 90, text, { fill, stroke: white, strokeWidth: 3, cornerRadius: 0 }))
    ]),
    ...['Minor', 'Serious', 'Severe'].map((name, i) => words(150 + i * 160, 272, 160, 34, name, { bold: true })),
    words(150, 304, 480, 34, 'How bad it would be', { textColor: blue }),
    words(-115, 118, 270, 34, 'How likely it is', { textColor: blue, rotation: 270 })
  ]
}

const responsibilities = (): SceneElement[] => [
  table(0, 0, 820, 210, [
    ['Task', 'Project lead', 'Engineer', 'Tester', 'Customer'],
    ['Requirements', 'A', 'R', 'C', 'C'],
    ['Design', 'A', 'R', 'I', 'C'],
    ['Build', 'A', 'R', 'C', 'I'],
    ['Tests', 'I', 'C', 'A, R', 'I'],
    ['Acceptance', 'R', 'I', 'C', 'A']
  ], { name: 'Who does what' }),
  words(0, 220, 820, 30, 'R does the work · A answers for it · C is asked · I is told', { fontSize: 14 })
]

export const workTemplates: readonly WorkTemplate[] = [
  { id: 'gantt', name: 'Gantt chart', keywords: 'schedule plan project weeks tasks milestones', parts: gantt },
  { id: 'flowchart', name: 'Flowchart', keywords: 'mermaid process steps decision yes no', parts: flowchart },
  { id: 'sequence', name: 'Sequence diagram', keywords: 'uml mermaid messages lifelines vertical lines swimlanes calls', parts: sequence },
  { id: 'classes', name: 'Class diagram', keywords: 'uml mermaid software objects inheritance', parts: classes },
  { id: 'states', name: 'State diagram', keywords: 'uml mermaid status transitions machine', parts: states },
  { id: 'database', name: 'Database tables', keywords: 'entity relationship er mermaid data model', parts: database },
  { id: 'system', name: 'System overview', keywords: 'architecture software layers services components', parts: system },
  { id: 'kanban', name: 'Task board', keywords: 'kanban scrum agile sprint to do doing done', parts: kanban },
  { id: 'timeline', name: 'Timeline', keywords: 'roadmap milestones project history dates', parts: timeline },
  { id: 'breakdown', name: 'Work breakdown', keywords: 'wbs project tree tasks organisation chart', parts: breakdown },
  { id: 'risks', name: 'Risk matrix', keywords: 'likelihood impact project safety', parts: risks },
  { id: 'responsibilities', name: 'Who does what', keywords: 'raci responsibilities roles project table', parts: responsibilities }
]

/** In one group, so that it moves as a whole. */
export function workElements({ name, parts }: WorkTemplate): SceneElement[] {
  const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, name)
  return [group, ...parts().map((element) => ({ ...element, parent: group.id }))]
}

export function workScene(template: WorkTemplate): Scene {
  const elements = workElements(template)
  return { ...emptyScene, elements: Object.fromEntries(elements.map((element) => [element.id, element])), order: elements.map(({ id }) => id) }
}
