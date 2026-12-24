import { convertSvg } from '../import/svgShapes'
import { createElement } from '../scene/defaults'
import type { SceneElement } from '../scene/model'

/** Words to change: where they go, what's there at first with its lines broken, and their size. */
type Words = readonly [x: number, y: number, width: number, height: number, text: string, size?: number, colour?: string]

/** A well-known kind of joke, drawn for Duranva, with places for your own words. */
export interface Meme {
  readonly id: string
  readonly name: string
  readonly keywords: string
  readonly width: number
  readonly height: number
  readonly art: string
  readonly words: readonly Words[]
}

/** Marks one of these being dragged to the canvas. */
export const memePrefix = 'meme/'

const ink = '#1F2933'
const [skin, blue, red, green, yellow, grey] = ['#F6D7B8', '#7FB2D9', '#E58B7B', '#9CCB9A', '#F5D36B', '#C9D3DA']

const area = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`
const lines = (d: string, width = 5) => `<path d="${d}" fill="none" stroke-width="${width}"/>`
const block = (x: number, y: number, w: number, h: number, fill: string, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const plain = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="none"/>`
const ball = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const dot = (x: number, y: number, r = 4, fill = ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="none"/>`

const faces = {
  happy: dot(-12, -4) + dot(12, -4) + lines('M-14 9Q0 24 14 9', 4),
  smug: lines('M-18 -5H-6M6 -5H18M-8 13Q6 18 15 8', 4),
  flat: dot(-12, -4) + dot(12, -4) + lines('M-11 14H11', 4),
  sad: dot(-12, -3) + dot(12, -3) + lines('M-12 18Q0 6 12 18M-20 -15L-8 -19M20 -15L8 -19', 4),
  cross: dot(-12, -2) + dot(12, -2) + lines('M-11 16Q0 10 11 16M-20 -17L-6 -11M20 -17L6 -11', 4),
  shocked: dot(-12, -6, 5) + dot(12, -6, 5) + `<ellipse cx="0" cy="13" rx="7" ry="9" fill="${ink}" stroke="none"/>`,
  left: dot(-21, -4) + dot(-3, -4) + lines('M-20 11Q-10 18 0 10', 4),
  right: dot(3, -4) + dot(21, -4) + lines('M0 10Q10 18 20 11', 4)
}
/** Someone from the waist up, with the middle of the head at a place. Arms start at the shoulders, near -30 60 and 30 60. */
const person = (x: number, y: number, shirt: string, face: keyof typeof faces, arms = 'M-32 62L-48 120M32 62L48 120', hair = '') =>
  `<g transform="translate(${x} ${y})">${area('M-26 40H26Q40 42 42 62L44 130H-44L-42 62Q-40 42 -26 40Z', shirt)}${lines(arms, 7)}${ball(0, 0, 34, skin)}${hair}${faces[face]}</g>`
const shortHair = area('M-35 -4Q-38 -40 0 -40Q38 -40 35 -4Q24 -22 0 -22Q-24 -22 -35 -4Z', '#5B4636')
const longHair = area('M-34 46Q-52 -44 0 -42Q52 -44 34 46Q28 34 32 0Q22 -20 0 -20Q-22 -20 -32 0Q-28 34 -34 46Z', '#8A5A33')
const flame = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${area('M0 0C-34 0 -38 -34 -20 -56C-18 -44 -12 -40 -8 -42C-14 -66 0 -84 10 -96C10 -74 36 -58 32 -28C30 -8 18 0 0 0Z', '#F0883E')}${area('M0 -4C-16 -4 -18 -22 -6 -40C0 -30 16 -28 14 -14C12 -6 8 -4 0 -4Z', yellow)}</g>`

const twoRows = (left: string, right = '') => plain(0, 0, 600, 600, '#FFFFFF') + plain(0, 0, 280, 300, '#F6E3B5') + plain(0, 300, 280, 300, '#CFE3F1') + left + right + lines('M0 300H600M280 0V600')

export const memes: readonly Meme[] = [
  {
    id: 'no-yes', name: 'No, yes', keywords: 'reject approve prefer dislike like two panels', width: 600, height: 600,
    art: twoRows(person(130, 110, red, 'cross', 'M-32 62L-66 118M32 62L78 78L88 20', shortHair) + lines('M88 20L80 2M88 20L90 0M88 20L100 3', 5).replace('<path', '<path transform="translate(130 110)"') + person(130, 410, red, 'happy', 'M-32 62L-66 118M32 62L70 92L92 44', shortHair) + lines('M222 454V430M222 454L208 448', 6)),
    words: [[300, 40, 280, 220, 'The old way', 34], [300, 340, 280, 220, 'The better way', 34]]
  },
  {
    id: 'two-buttons', name: 'Two buttons', keywords: 'hard choice decision sweating', width: 600, height: 640,
    art: plain(0, 0, 600, 640, '#DCEAF4') + block(50, 40, 500, 230, grey, 14) + `<ellipse cx="180" cy="216" rx="58" ry="24" fill="#8F2F22"/><ellipse cx="180" cy="204" rx="58" ry="24" fill="${red}"/><ellipse cx="420" cy="216" rx="58" ry="24" fill="#8F2F22"/><ellipse cx="420" cy="204" rx="58" ry="24" fill="${red}"/>` + person(300, 420, blue, 'shocked', 'M-32 62L-90 40L-104 -40M32 62L52 20L38 2', shortHair) + area('M352 372Q344 386 352 392Q360 386 352 372Z', blue) + area('M246 380Q238 394 246 400Q254 394 246 380Z', blue) + area('M362 410Q354 424 362 430Q370 424 362 410Z', blue),
    words: [[75, 60, 210, 110, 'One option', 26], [315, 60, 210, 110, 'The other option', 26], [150, 560, 300, 60, 'Me', 32]]
  },
  {
    id: 'looking-back', name: 'Looking back', keywords: 'distracted tempted new shiny three people', width: 800, height: 480,
    art: plain(0, 0, 800, 480, '#E6EDF1') + plain(0, 330, 800, 150, '#C4CED6') + lines('M0 330H800', 3) + block(40, 60, 130, 150, '#F4F7F9') + block(630, 60, 130, 150, '#F4F7F9') + person(170, 190, red, 'left', 'M-32 62L-56 120M32 62L52 118', longHair) + person(430, 170, blue, 'left', 'M-32 62L-54 118M32 62L86 110', shortHair) + person(600, 190, green, 'cross', 'M-32 62L-84 92M32 62L58 116', longHair),
    words: [[60, 340, 220, 90, 'Something new', 28], [320, 340, 220, 90, 'Me', 28], [560, 340, 220, 90, 'What I should be doing', 28]]
  },
  {
    id: 'bigger-ideas', name: 'Bigger and bigger ideas', keywords: 'expanding brain galaxy mind levels four panels', width: 640, height: 800,
    art: plain(0, 0, 640, 800, '#FFFFFF') + [0, 1, 2, 3].map((n) => {
      const y = n * 200
      const rays = Array.from({ length: n * 6 }, (_, i) => {
        const angle = (i / (n * 6)) * 2 * Math.PI
        const at = (r: number) => `${Math.round(480 + r * Math.cos(angle))} ${Math.round(y + 96 + r * Math.sin(angle))}`
        return `M${at(66)}L${at(76 + n * 5)}`
      }).join('')
      return `${plain(320, y, 320, 200, ['#24364A', '#27527A', '#5A4B9A', '#B5488A'][n]!)}${rays ? `<path d="${rays}" fill="none" stroke="${yellow}" stroke-width="5"/>` : ''}${area(`M446 ${y + 170}V${y + 142}C414 ${y + 118} 420 ${y + 46} 480 ${y + 44}C540 ${y + 46} 546 ${y + 118} 514 ${y + 142}V${y + 170}Z`, '#DCEAF4')}<ellipse cx="480" cy="${y + 88}" rx="${12 + n * 8}" ry="${9 + n * 6}" fill="${[grey, '#F2B8C6', yellow, '#FFFFFF'][n]!}"/>`
    }).join('') + lines('M0 200H640M0 400H640M0 600H640M320 0V800'),
    words: [[15, 20, 290, 160, 'A simple idea', 28], [15, 220, 290, 160, 'A better idea', 28], [15, 420, 290, 160, 'A brilliant idea', 28], [15, 620, 290, 160, 'Something ridiculous', 28]]
  },
  {
    id: 'convince-me', name: 'Convince me', keywords: 'change my mind table sign opinion debate', width: 760, height: 520,
    art: plain(0, 0, 760, 520, '#D5E8D0') + plain(0, 380, 760, 140, '#B9CDB2') + block(88, 200, 24, 180, '#A9774A') + ball(100, 140, 74, '#7FAE7B') + person(230, 170, blue, 'smug', 'M-32 62L-50 128M32 62L70 104L36 130', shortHair) + block(120, 300, 560, 26, '#A9774A', 4) + lines('M160 326V480M640 326V480', 9) + block(300, 310, 340, 150, '#FFFFFF', 4) + block(410, 262, 34, 38, '#FFFFFF', 4) + lines('M444 270Q462 272 444 290', 4),
    words: [[312, 320, 316, 90, 'An opinion', 30], [312, 408, 316, 44, 'Convince me I’m wrong', 22]]
  },
  {
    id: 'all-fine', name: 'Everything is fine', keywords: 'this is fine fire burning room calm robot', width: 760, height: 480,
    art: plain(0, 0, 760, 480, '#F7C873') + plain(0, 390, 760, 90, '#C98A4B') + block(560, 50, 110, 90, '#DCEAF4') + [[60, 400, 1.7], [160, 400, 1.1], [600, 400, 1.3], [700, 400, 2]].map(([x, y, s]) => flame(x!, y!, s!)).join('') + block(290, 220, 120, 150, grey, 14) + block(280, 110, 140, 100, '#EDF2F5', 22) + lines('M350 110V84') + dot(350, 80, 8, red) + dot(322, 152, 8) + dot(378, 152, 8) + lines('M326 180Q350 196 374 180', 5) + lines('M410 260L456 290L470 264', 8) + block(440, 296, 170, 16, '#A9774A', 3) + lines('M525 312V420M490 420H560', 9) + block(462, 256, 34, 38, '#FFFFFF', 4) + lines('M496 264Q514 268 496 284', 4) + lines('M320 370V420M380 370V420', 9) + `<path d="M120 60Q170 20 230 48T360 40T480 56" fill="none" stroke="#8A8178" stroke-width="12"/>`,
    words: [[110, 425, 540, 50, 'Everything is fine.', 32]]
  },
  {
    id: 'last-exit', name: 'Sudden exit', keywords: 'exit ramp highway car swerve left turn', width: 640, height: 640,
    art: plain(0, 0, 640, 640, '#CFE3F1') + plain(0, 300, 640, 340, '#A9C99B') + area('M200 640L290 300H350L380 640Z', '#77838C') + area('M345 400C400 420 500 380 640 390V500C520 480 420 520 372 560Z', '#77838C') + `<path d="M292 620L304 540M308 500L315 440M318 410L321 350" fill="none" stroke="#FFFFFF" stroke-width="6"/>` + lines('M180 40V310M460 40V310', 10) + block(60, 30, 250, 190, '#2F7D4F', 10) + block(330, 30, 250, 190, '#2F7D4F', 10) + `<path d="M185 212V178M185 178L173 192M185 178L197 192M440 205L470 180M470 180H452M470 180V198" fill="none" stroke="#FFFFFF" stroke-width="6"/>` + `<g transform="translate(450 470) rotate(-14)">${area('M-80 20V-6Q-78 -18 -52 -20L-30 -48H26L50 -20Q78 -18 80 0V20Z', red)}${area('M-36 -20L-22 -40H-4V-20ZM6 -20V-40H22L36 -20Z', '#DCEAF4')}${ball(-46, 22, 17, '#3A464F')}${ball(46, 22, 17, '#3A464F')}</g>` + lines('M300 580Q330 520 370 500M330 600Q352 548 386 528', 6),
    words: [[70, 40, 230, 130, 'What was planned', 26, '#FFFFFF'], [340, 40, 230, 130, 'What sounds more fun', 26, '#FFFFFF'], [340, 540, 220, 60, 'Me', 32]]
  },
  {
    id: 'agreement', name: 'Agreement', keywords: 'handshake epic arms both sides common', width: 760, height: 480,
    art: plain(0, 0, 760, 480, '#F6E3B5') + area('M0 480V330C100 300 180 240 300 150L380 90L430 150L390 200C300 280 200 380 130 480Z', skin) + area('M760 480V330C660 300 580 240 470 160L390 96L340 130L330 160L380 210C460 280 560 380 630 480Z', '#B98258') + area('M0 480V330L70 302L150 452L130 480Z', blue) + area('M760 480V330L690 302L610 452L630 480Z', green) + lines('M340 160L372 190M356 140L392 172M374 124L410 156', 4),
    words: [[20, 130, 200, 80, 'One team', 28], [540, 130, 200, 80, 'Another team', 28], [210, 14, 340, 70, 'What they agree on', 30]]
  },
  {
    id: 'mistaken', name: 'Is this a…?', keywords: 'butterfly pigeon confused wrong mistaken question', width: 700, height: 560,
    art: plain(0, 0, 700, 560, '#DDEBD3') + plain(0, 400, 700, 160, '#A9C99B') + block(30, 70, 120, 330, '#EFE6D2') + block(54, 110, 72, 84, '#CFE3F1') + person(270, 210, yellow, 'right', 'M-32 62L-58 124M32 62L92 76L132 24', shortHair) + lines('M256 206H282M288 206H304', 3) + `<g transform="translate(480 160)">${area('M0 0C-12 -52 -66 -56 -58 -14C-54 8 -26 12 0 4C-26 14 -36 48 -14 48C0 46 2 20 0 4Z', '#F0A64E')}${area('M4 0C16 -52 70 -56 62 -14C58 8 30 12 4 4C30 14 40 48 18 48C4 46 2 20 4 4Z', '#F0A64E')}${lines('M2 -10V32M2 -10L-8 -28M2 -10L12 -28', 5)}</g>`,
    words: [[180, 350, 190, 50, 'Me', 28], [400, 220, 170, 70, 'Something ordinary', 24], [60, 470, 580, 70, 'Is this something else?', 34]]
  },
  {
    id: 'expectation', name: 'Expectation, reality', keywords: 'plan versus result disappointment rocket', width: 760, height: 460,
    art: plain(0, 0, 380, 460, '#CFE3F1') + plain(380, 0, 380, 460, '#E3DDD3') + area('M190 90C226 130 230 190 226 260H154C150 190 154 130 190 90Z', '#FFFFFF') + area('M154 210L122 270V296L156 262ZM226 210L258 270V296L224 262Z', red) + ball(190, 176, 18, blue) + area('M168 264H212L190 340Z', '#F0883E') + `<g transform="translate(570 270) rotate(68)">${area('M0 -90C36 -50 40 10 36 80H-36C-40 10 -36 -50 0 -90Z', '#EDEDED')}${area('M36 30L68 90V116L34 82Z', red)}${ball(0, -4, 18, grey)}${lines('M-20 40L0 56L-12 74', 4)}</g>` + `<path d="M470 190Q450 160 478 140T470 90M520 170Q500 140 528 120" fill="none" stroke="#8A8178" stroke-width="9"/>` + lines('M430 340H730', 5) + lines('M380 0V460'),
    words: [[20, 20, 340, 50, 'Expectation', 32], [400, 20, 340, 50, 'Reality', 32], [20, 370, 340, 80, 'The plan', 26], [400, 370, 340, 80, 'What happened', 26]]
  },
  {
    id: 'same-thing', name: 'They’re the same', keywords: 'same picture compare difference identical', width: 700, height: 640,
    art: plain(0, 0, 700, 640, '#EDEFF1') + `<g transform="rotate(-4 190 160)">${block(50, 50, 280, 220, '#FFFFFF')}</g><g transform="rotate(4 510 160)">${block(370, 50, 280, 220, '#FFFFFF')}</g>` + plain(0, 320, 700, 320, '#CFE3F1') + lines('M0 320H700') + person(350, 430, green, 'smug', 'M-32 62L-60 124M32 62L60 124', longHair),
    words: [[70, 80, 240, 160, 'This one', 30], [390, 80, 240, 160, 'That one', 30], [90, 565, 520, 60, 'They’re the same thing.', 32]]
  },
  {
    id: 'top-bottom', name: 'Top and bottom', keywords: 'classic caption reaction facepalm success', width: 600, height: 600,
    art: Array.from({ length: 16 }, (_, i) => {
      // Rays that meet the edges and the corners of the square.
      const corners = ['300 0', '450 0', '600 0', '600 150', '600 300', '600 450', '600 600', '450 600', '300 600', '150 600', '0 600', '0 450', '0 300', '0 150', '0 0', '150 0', '300 0']
      const corner = (n: number) => corners[n]!
      return `<path d="M300 300L${corner(i)}L${corner(i + 1)}Z" fill="${i % 2 ? '#2F6E9E' : '#4C90C2'}" stroke="none"/>`
    }).join('') + person(300, 260, yellow, 'happy', 'M-32 62L-86 46L-94 -24M32 62L86 46L94 -24', shortHair),
    words: [[30, 20, 540, 100, 'TOP WORDS', 48, '#FFFFFF'], [30, 480, 540, 100, 'BOTTOM WORDS', 48, '#FFFFFF']]
  }
]

/** The whole picture without the words. */
export const memeArt = ({ art }: Meme) => `<g stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${art}</g>`

/** Every part as something that can be edited, in one group. */
export async function memeElements({ name, width, height, words, ...meme }: Meme): Promise<SceneElement[]> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${memeArt({ name, width, height, words, ...meme })}</svg>`
  const { elements } = await convertSvg(new TextEncoder().encode(svg), { x: 0, y: 0, width, height })
  const picture = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, 'Picture')
  const texts = words.map(([x, y, w, h, text, fontSize = 28, textColor = ink], i) => ({
    // A box without an outline keeps the words in the middle, however many there are.
    ...createElement('rectangle', { x, y, width: w, height: h }, `Words ${i + 1}`),
    fill: 'transparent', strokeWidth: 0, cornerRadius: 0, text, fontSize, textColor, bold: true
  }))
  const group = createElement('group', { x: 0, y: 0, width: 0, height: 0 }, name)
  return [...elements.map((e) => (e.parent ? e : { ...e, parent: picture.id })), { ...picture, parent: group.id }, ...texts.map((e) => ({ ...e, parent: group.id })), group]
}
