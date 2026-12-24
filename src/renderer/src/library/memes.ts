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
  },
  {
    id: 'dominoes', name: 'Small start, big end', keywords: 'domino effect consequence chain reaction', width: 800, height: 460,
    art: plain(0, 0, 800, 460, '#E6EDF1') + plain(0, 370, 800, 90, '#C9A27A') + lines('M0 370H800') + [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const height = 40 + i * i * 6.5
      return `<g transform="translate(${190 + i * 62 + i * i * 4} 370) rotate(${i < 2 ? 14 : 0})">${block(0, -height, 16 + i * 6, height, i % 2 ? '#F4F7F9' : grey, 3)}</g>`
    }).join('') + person(80, 240, blue, 'happy', 'M-32 62L-48 120M32 62L98 100', shortHair),
    words: [[20, 385, 330, 60, 'One small change', 26], [430, 385, 350, 60, 'A huge result', 26]]
  },
  {
    id: 'iceberg', name: 'Below the surface', keywords: 'iceberg hidden work underwater tip visible', width: 640, height: 720,
    art: plain(0, 0, 640, 720, '#DCEAF4') + plain(0, 230, 640, 490, '#3D7FAE') + area('M230 230L280 130L330 80L372 140L420 230Z', '#FFFFFF') + area('M150 230H490L540 350L480 520L350 670L230 560L120 380Z', '#A9D3EA') + lines('M330 80L318 160L340 230M280 130L318 160M230 370L300 330L410 360M300 330L280 250', 3) + lines('M0 230Q40 216 80 230T160 230M480 230Q520 216 560 230T640 230', 5),
    words: [[20, 40, 210, 130, 'What people see', 28], [180, 400, 290, 130, 'All the work behind it', 30]]
  },
  {
    id: 'three-heads', name: 'One of these three', keywords: 'dragon hydra silly odd one out serious', width: 760, height: 560,
    art: plain(0, 0, 760, 560, '#DDEBD3') + area('M180 560C190 440 150 360 130 240H200C220 330 280 380 340 390L345 200H415L420 390C480 380 540 330 560 240H630C610 360 570 440 580 560Z', '#7FAE7B') + [[165, 190, 'cross'], [380, 150, 'cross'], [595, 190, 'happy']].map(([x, y, face]) => `<g transform="translate(${x} ${y})">${area('M-44 -30L-62 -78L-18 -50ZM44 -30L62 -78L18 -50Z', yellow)}${area('M-56 -34Q0 -72 56 -34Q66 20 34 52Q0 72 -34 52Q-66 20 -56 -34Z', '#9CCB9A')}<g transform="scale(1.5)">${faces[face as 'cross' | 'happy']}</g>${face === 'happy' ? area('M-6 27V46Q6 58 14 44V26Z', red) : area('M-14 27L-9 38L-4 26ZM4 26L9 38L14 27Z', '#FFFFFF')}</g>`).join(''),
    words: [[60, 20, 210, 80, 'Serious', 28], [275, 6, 210, 60, 'Also serious', 28], [490, 20, 210, 80, 'This one', 28], [260, 450, 240, 80, 'The team', 30]]
  },
  {
    id: 'always-was', name: 'It always was', keywords: 'astronaut space earth always has been secret', width: 800, height: 480,
    art: plain(0, 0, 800, 480, '#101C2C') + [[60, 60], [180, 130], [300, 40], [700, 50], [760, 180], [620, 130], [40, 260], [480, 60]].map(([x, y]) => dot(x!, y!, 3, '#FFFFFF')).join('') + ball(150, 210, 95, blue) + area('M95 160Q130 130 160 150Q180 180 140 200Q100 210 95 160ZM170 230Q210 210 226 236Q214 276 180 280Q160 256 170 230Z', '#9CCB9A') + area('M0 480V430Q400 340 800 430V480Z', grey) + [[380, 300, 'M-32 62L-56 116M32 62L52 118'], [610, 280, 'M-32 62L-108 58M32 62L52 118']].map(([x, y, arms]) => `<g transform="translate(${x} ${y})">${block(-52, 40, 104, 84, '#B7C3CC', 12)}${area('M-26 40H26Q40 42 42 62L44 130H-44L-42 62Q-40 42 -26 40Z', '#FFFFFF')}${lines(arms as string, 9)}${ball(0, 0, 46, '#FFFFFF')}${block(-36, -22, 66, 46, '#F0A64E', 20)}</g>`).join('') + block(466, 324, 40, 24, red, 4) + lines('M500 336H512', 8),
    words: [[250, 150, 240, 80, 'Wait, it’s all like this?', 26, '#FFFFFF'], [530, 130, 240, 80, 'It always was.', 26, '#FFFFFF']]
  },
  {
    id: 'still-waiting', name: 'Still waiting', keywords: 'skeleton bench waiting forever late answer', width: 600, height: 620,
    art: plain(0, 0, 600, 620, '#DDEBD3') + plain(0, 480, 600, 140, '#A9C99B') + lines('M90 300H510M90 340H510', 14) + block(80, 390, 440, 22, '#A9774A', 4) + lines('M110 280V520M490 280V520', 10) + `<g transform="translate(300 210)">${area('M-38 -8Q-40 -50 0 -50Q40 -50 38 -8Q36 14 20 18V36H-20V18Q-36 14 -38 -8Z', '#FFFFFF')}${dot(-14, -8, 9)}${dot(14, -8, 9)}${lines('M-8 26V36M0 26V36M8 26V36', 3)}</g>` + `<path d="M300 246V390M262 280Q300 262 338 280M266 306Q300 290 334 306M270 332Q300 318 330 332M262 280L236 350L280 386M338 280L364 350L320 386M300 390L260 396L250 510M300 390L340 396L350 510M250 510H228M350 510H372" fill="none" stroke="#FFFFFF" stroke-width="13"/><path d="M262 280Q300 262 338 280M266 306Q300 290 334 306M270 332Q300 318 330 332" fill="none" stroke-width="3"/>` + lines('M430 380Q470 330 420 320M150 470Q170 440 160 420', 3),
    words: [[40, 20, 520, 110, 'Me, waiting for an answer', 34]]
  },
  {
    id: 'plan-board', name: 'Wait, what?', keywords: 'plan presentation board four panels mistake realise', width: 760, height: 640,
    art: plain(0, 0, 760, 640, '#E6EDF1') + [[0, 0, 'happy'], [380, 0, 'happy'], [0, 320, 'happy'], [380, 320, 'shocked']].map(([x, y, face]) => person((x as number) + 86, (y as number) + 160, grey, face as 'happy' | 'shocked', 'M-32 62L-48 120M32 62L66 40L82 6', '') + block((x as number) + 170, (y as number) + 30, 190, 220, '#FFFFFF', 4) + lines(`M${(x as number) + 200} ${(y as number) + 250}L${(x as number) + 180} ${(y as number) + 310}M${(x as number) + 330} ${(y as number) + 250}L${(x as number) + 350} ${(y as number) + 310}`, 7)).join('') + lines('M380 0V640M0 320H760', 5),
    words: [[180, 45, 170, 190, 'Make a plan', 26], [560, 45, 170, 190, 'Follow the plan', 26], [180, 365, 170, 190, 'It goes wrong', 26], [560, 365, 170, 190, 'It goes wrong', 26]]
  },
  {
    id: 'trade-offer', name: 'Trade offer', keywords: 'deal receive exchange negotiate suit', width: 640, height: 640,
    art: plain(0, 0, 640, 640, '#5A4038') + plain(0, 0, 640, 110, red) + plain(0, 480, 640, 160, '#3F2C27') + `<g transform="translate(320 300) scale(1.5)">${area('M-26 40H26Q40 42 42 62L44 130H-44L-42 62Q-40 42 -26 40Z', '#33414D')}${area('M-12 40L0 62L12 40Z', '#FFFFFF')}${area('M-4 58H4L7 92L0 100L-7 92Z', '#C0392B')}${lines('M-32 62L-58 100L-14 104M32 62L58 100L14 104', 8)}${area('M-16 98L0 76L16 98L0 112Z', skin)}${ball(0, 0, 34, skin)}${shortHair}${faces.smug}</g>`,
    words: [[60, 20, 520, 70, 'TRADE OFFER', 46, '#FFFFFF'], [15, 140, 200, 60, 'I get:', 28, '#FFFFFF'], [425, 140, 200, 60, 'You get:', 28, '#FFFFFF'], [15, 210, 200, 180, 'Your help', 28, '#FFFFFF'], [425, 210, 200, 180, 'My thanks', 28, '#FFFFFF'], [60, 540, 520, 70, 'Do we have a deal?', 30, '#FFFFFF']]
  },
  {
    id: 'bell-curve', name: 'Three opinions', keywords: 'bell curve beginner expert middle overthinking normal distribution', width: 800, height: 540,
    art: plain(0, 0, 800, 540, '#FFFFFF') + area('M40 440C200 440 260 170 400 170C540 170 600 440 760 440Z', '#CFE3F1') + lines('M40 440H760') + `<path d="M230 440V340M570 440V340" fill="none" stroke-width="3" stroke-dasharray="8 8"/>` + `<g transform="translate(120 360)">${ball(0, 0, 40, skin)}${faces.happy}</g><g transform="translate(400 280)">${ball(0, 0, 44, skin)}${faces.cross}${lines('M-24 -8H-2M2 -8H24M-2 -8H2', 3)}${area('M30 -26Q22 -14 30 -8Q38 -14 30 -26Z', blue)}</g><g transform="translate(680 360)">${area('M-46 60Q-60 -56 0 -56Q60 -56 46 60Z', '#5A4B9A')}${ball(0, 0, 38, skin)}${faces.smug}</g>`,
    words: [[20, 220, 210, 90, 'Just use a table', 26], [220, 30, 360, 120, 'No! You need three tools and a dashboard!', 26], [570, 220, 210, 90, 'Just use a table', 26], [40, 455, 180, 60, 'Beginner', 24], [310, 455, 180, 60, 'In between', 24], [580, 455, 180, 60, 'Expert', 24]]
  },
  {
    id: 'balloon', name: 'Held back', keywords: 'running away balloon catch stopped goal reach pink', width: 640, height: 760,
    art: plain(0, 0, 640, 380, '#B9CFE3') + plain(0, 380, 640, 380, '#6E8AA6') + [[170, 130, 0, yellow], [250, 520, 380, '#D9BC62']].map(([x, y, top, fill]) => `<ellipse cx="560" cy="${(top as number) + 130}" rx="110" ry="112" fill="${fill}"/>` + `<g transform="translate(${x} ${y})">${area('M-30 34Q-50 120 -56 236H40Q46 130 34 34Z', '#EDF2F5')}${ball(0, 0, 46, '#EDF2F5')}${dot(-6, -10, 6)}${dot(18, -10, 6)}${area('M-8 10H30Q24 34 8 32Q-6 28 -8 10Z', '#8F2F22')}${lines('M22 70Q80 60 150 40M150 40L172 28M150 40L176 42M150 40L170 56M16 110Q84 116 160 92M160 92L184 80M160 92L188 94M160 92L180 108', 8)}</g>`).join('') + `<g transform="translate(90 540)">${area('M-84 220V20Q-80 -96 0 -96Q84 -96 84 20V220Z', '#E9A3C9')}${dot(-6, -36, 7)}${dot(34, -36, 7)}${lines('M4 -8Q16 -2 28 -8M-30 -52Q-20 -60 -10 -56M28 -56Q38 -60 48 -52', 4)}</g>` + lines('M150 640Q230 700 288 640M160 690Q240 740 300 684', 20) + `<path d="M150 640Q230 700 288 640M160 690Q240 740 300 684" fill="none" stroke="#E9A3C9" stroke-width="12"/>` + area('M212 500Q202 518 212 526Q222 518 212 500Z', blue) + lines('M0 380H640'),
    words: [[465, 70, 170, 120, 'My free evening', 26], [60, 270, 180, 70, 'Me', 30], [465, 450, 170, 120, 'My free evening', 26], [6, 575, 160, 110, 'One more meeting', 24], [188, 700, 120, 50, 'Me', 26]]
  },
  {
    id: 'next-door', name: 'Who is next?', keywords: 'doors grim reaper knocking one after another replaced', width: 800, height: 480,
    art: plain(0, 0, 800, 480, '#EFE6D2') + plain(0, 390, 800, 90, '#C9A27A') + lines('M0 390H800') + [30, 210, 390].map((x) => block(x, 110, 130, 280, '#5B4636') + area(`M${x} 110L${x + 44} 136V416L${x} 390Z`, '#B98258') + area(`M${x + 60} 390Q${x + 90} 366 ${x + 124} 390L${x + 140} 430Q${x + 100} 446 ${x + 66} 426Z`, '#B3423A')).join('') + block(620, 110, 140, 280, '#B98258') + dot(640, 260, 7, yellow) + `<g transform="translate(560 230)">${area('M-46 190Q-60 -50 0 -56Q60 -50 46 190Z', '#2B3640')}${ball(0, 0, 26, '#FFFFFF')}${dot(-9, -3, 6)}${dot(10, -3, 6)}${lines('M30 70L66 40', 12)}${lines('M-44 190V-80', 7)}${area('M-44 -80Q10 -120 60 -80Q10 -98 -44 -64Z', grey)}</g>`,
    words: [[20, 30, 150, 70, 'Paper maps', 22], [200, 30, 150, 70, 'Fax machines', 22], [380, 30, 150, 70, 'Phone books', 22], [610, 30, 170, 70, 'My old laptop', 22], [470, 330, 180, 50, 'Time', 26, '#FFFFFF']]
  },
  {
    id: 'panic-calm', name: 'Panic, calm, panic', keywords: 'worry relief three rows stress', width: 600, height: 720,
    art: plain(0, 0, 600, 720, '#FFFFFF') + [['shocked', '#F3B8AE'], ['happy', '#CFE3F1'], ['shocked', red]].map(([face, fill], i) => plain(340, i * 240, 260, 240, fill!) + `<g transform="translate(470 ${i * 240 + 120}) scale(1.7)">${ball(0, 0, 44, '#EDF2F5')}${faces[face as 'shocked' | 'happy']}${face === 'shocked' ? lines('M-52 -34L-66 -46M52 -34L66 -46M-58 -8H-72M58 -8H72', 4) : ''}</g>`).join('') + lines('M0 240H600M0 480H600M340 0V720'),
    words: [[20, 30, 300, 180, 'The build is broken', 30], [20, 270, 300, 180, 'It was already broken yesterday', 30], [20, 510, 300, 180, 'I worked on it yesterday', 30]]
  },
  {
    id: 'cat-at-table', name: 'Shouting at the cat', keywords: 'woman yelling cat dinner argument innocent', width: 800, height: 440,
    art: plain(0, 0, 400, 440, '#E3DDD3') + plain(400, 0, 400, 440, '#DDEBD3') + person(130, 200, grey, 'cross', 'M-32 62L-50 120M32 62L150 40L176 34', longHair) + `<ellipse cx="130" cy="216" rx="12" ry="14" fill="#8F2F22"/>` + person(290, 230, blue, 'sad', 'M-32 62L-48 120M32 62L48 120', shortHair) + area('M530 400Q510 270 560 220L552 150L590 180H620L660 150L652 220Q700 270 680 400Z', '#FFFFFF') + dot(586, 212, 6) + dot(624, 212, 6) + area('M598 228H612L605 236Z', red) + lines('M605 236V244M590 250Q598 254 605 244Q612 254 620 250M570 232L538 226M570 242L540 246M640 232L672 226M640 242L670 246', 3) + block(420, 350, 360, 90, '#A9774A') + `<ellipse cx="605" cy="362" rx="80" ry="18" fill="#FFFFFF"/>` + area('M560 356Q590 334 610 354Q630 332 650 358Q605 374 560 356Z', '#9CCB9A') + lines('M400 0V440'),
    words: [[15, 15, 370, 90, 'You said it was finished!', 28], [415, 15, 370, 90, 'I said it was started', 28]]
  },
  {
    id: 'window-sign', name: 'Sign on the window', keywords: 'if those kids could read they would be very upset poster', width: 640, height: 830,
    art: plain(0, 0, 640, 380, '#CFE3F1') + plain(0, 250, 640, 130, '#A9C99B') + block(90, 170, 26, 110, '#8A6B4A') + ball(103, 130, 62, '#7FAE7B') + block(560, 170, 26, 110, '#8A6B4A') + ball(573, 120, 66, '#7FAE7B') + person(470, 210, '#33414D', 'cross', 'M-32 62L-120 50M32 62L72 20L60 -14', shortHair) + block(170, 30, 230, 270, '#FFFFFF', 3) + area('M150 44L186 16L196 30L160 58ZM384 16L420 44L410 58L374 30Z', yellow) + plain(0, 340, 640, 40, '#5F7480') + plain(0, 0, 18, 380, '#5F7480') + plain(622, 0, 18, 380, '#5F7480') +
      plain(0, 380, 640, 380, '#B4614F') + lines('M20 440H90M50 410V440M20 470H70M570 430H630M600 430V460M580 700H630M10 700H60', 3) + block(210, 420, 400, 210, '#8FA3AE') + [[300, 540, green, 'flat'], [390, 555, yellow, 'sad'], [480, 540, red, 'flat'], [565, 555, blue, 'sad']].map(([x, y, shirt, face], i) => `<g transform="translate(${x} ${y}) scale(.62)">${area('M-26 40H26Q40 42 42 62L44 120H-44L-42 62Q-40 42 -26 40Z', shirt as string)}${ball(0, 0, 34, skin)}${i % 2 ? longHair : shortHair}${faces[face as 'flat' | 'sad']}</g>`).join('') + `<path d="M210 420H610V630H210ZM410 420V630" fill="none" stroke="#3F6E8C" stroke-width="14"/>` + person(120, 560, '#7D77B5', 'right', 'M-32 62L-50 130M32 62L60 120', shortHair) + lines('M94 556H142M142 556H160', 3) + `<g transform="translate(330 640) scale(.85)">${area('M-26 40H26Q40 42 42 62L44 150H-44L-42 62Q-40 42 -26 40Z', '#33414D')}${ball(0, 0, 34, skin)}${area('M-35 6Q-38 -40 0 -40Q38 -40 35 -4Q34 20 20 30Q-28 34 -35 6Z', '#5B4636')}</g>` + plain(0, 760, 640, 70, ink),
    words: [[180, 60, 210, 220, 'Read the manual first', 30], [20, 765, 600, 60, 'If they could read, they’d be very upset.', 28, '#FFFFFF']]
  },
  {
    id: 'argument', name: 'The argument', keywords: 'shouting chair throw fight office four rows angry', width: 560, height: 1040,
    art: [0, 1, 2, 3].map((i) => plain(0, i * 260, 560, 260, ['#E6EDF1', '#E3DDD3', '#DCE3E0', '#E6EDF1'][i]!)).join('') + block(20, 30, 90, 70, '#5F7480') + block(430, 290, 100, 200, '#F4F7F9') + block(20, 560, 130, 90, '#F4F7F9') + `<g transform="translate(400 120)">${area('M-26 40H26Q40 42 42 62L48 140H-48L-42 62Q-40 42 -26 40Z', '#33414D')}${lines('M-32 62L-100 84L-150 60M32 62L62 130', 9)}${ball(0, 0, 36, skin)}${area('M-37 -8Q-34 -42 2 -42Q38 -42 37 -8ZM-37 -8H-66L-60 -16H-37Z', '#2B3640')}${lines('M-22 -2L-8 4M20 -2L6 4', 4)}<ellipse cx="0" cy="18" rx="12" ry="11" fill="#8F2F22"/></g>` + [[170, 380, 'M-32 62L-70 120M32 62L70 120'], [180, 900, 'M-32 62L-60 130M32 62L120 56L170 40']].map(([x, y, arms]) => `<g transform="translate(${x} ${y})">${(y as number) < 500 ? block(-80, -10, 160, 150, '#3F4A54', 20) : ''}${area('M-26 40H26Q40 42 42 62L48 140H-48L-42 62Q-40 42 -26 40Z', '#4A5660')}${lines(arms as string, 9)}${ball(0, 0, 36, skin)}${area('M-37 -4Q-40 -42 0 -42Q40 -42 37 -4Q24 -24 0 -24Q-24 -24 -37 -4Z', '#FFFFFF')}${lines('M-22 -4L-8 2M22 -4L8 2', 4)}<ellipse cx="0" cy="22" rx="11" ry="10" fill="#8F2F22"/>${area('M-22 26Q-26 6 0 8Q26 6 22 26L16 26Q14 14 0 14Q-14 14 -16 26Z', '#FFFFFF')}</g>`).join('') + `<g transform="translate(110 650) scale(.8)">${area('M-26 40H26Q40 42 42 62L48 140H-48L-42 62Q-40 42 -26 40Z', '#4A5660')}${ball(0, 0, 36, skin)}${area('M-37 -4Q-40 -42 0 -42Q40 -42 37 -4Q24 -24 0 -24Q-24 -24 -37 -4Z', '#FFFFFF')}${faces.shocked}</g><g transform="translate(410 650) scale(.9)">${area('M-26 40H26Q40 42 42 62L48 140H-48L-42 62Q-40 42 -26 40Z', '#33414D')}${lines('M-32 62L-90 0M32 62L-70 -20', 9)}${ball(0, 0, 36, skin)}${area('M-37 -8Q-34 -42 2 -42Q38 -42 37 -8ZM-37 -8H-66L-60 -16H-37Z', '#2B3640')}${faces.cross}</g><g transform="translate(270 610) rotate(-35)">${block(-34, -40, 68, 50, '#5F7480', 8)}${block(-38, 14, 76, 16, '#5F7480', 6)}${lines('M0 30V54M-28 66L0 54L28 66', 6)}</g>` + [0, 1, 2, 3].map((i) => plain(0, i * 260 + 212, 560, 48, ink)).join(''),
    words: [[20, 212, 520, 48, 'It has to be finished today!', 26, '#FFFFFF'], [20, 472, 520, 48, 'It was finished yesterday!', 26, '#FFFFFF'], [20, 732, 520, 48, 'Then why isn’t it here?', 26, '#FFFFFF'], [20, 992, 520, 48, 'You never asked for it!', 26, '#FFFFFF']]
  },
  {
    id: 'good-bad-news', name: 'Good news, bad news', keywords: 'disappointed happy then sad smile fades two rows', width: 700, height: 460,
    art: plain(0, 0, 700, 460, '#FFFFFF') + plain(420, 0, 280, 230, '#E8D9A8') + plain(420, 230, 280, 230, '#C3CBD1') + [[115, 'M-8 -10H-2M14 -10H20', area('M-14 6H24Q20 28 5 28Q-10 28 -14 6Z', '#FFFFFF')], [345, 'M-16 -22L0 -18M12 -18L28 -22', `<ellipse cx="6" cy="18" rx="12" ry="7" fill="#8F2F22"/>`]].map(([y, brows, mouth], i) => `<g transform="translate(560 ${y}) scale(1.8)">${area('M-60 66Q-40 40 0 40Q44 40 64 66Z', '#33414D')}${ball(0, 0, 38, '#8D5B3E')}${ball(-36, 2, 8, '#8D5B3E')}${dot(-6, -6, 4)}${dot(18, -6, 4)}${i ? lines(brows as string, 3) : lines('M-14 -18Q-6 -24 2 -18M12 -18Q20 -24 28 -18', 3)}${mouth}</g>`).join('') + lines('M0 230H700M420 0V460'),
    words: [[20, 20, 380, 190, 'The meeting is cancelled', 32], [20, 250, 380, 190, 'It’s moved to Friday evening', 32]]
  },
  {
    id: 'awake-brain', name: 'Awake at night', keywords: 'brain sleep bed are you asleep thought four panels', width: 720, height: 720,
    art: plain(0, 0, 720, 720, '#F3D9D3') + plain(360, 0, 360, 360, '#8C98A3') + plain(360, 360, 360, 360, '#27313A') + [0, 360].map((y) => `<g transform="translate(170 ${y + 235})">${area('M-120 10C-140 -40 -90 -76 -60 -66C-40 -96 20 -96 40 -72C90 -86 134 -40 118 0C130 40 80 72 40 60C10 84 -40 80 -60 62C-100 70 -126 44 -120 10Z', '#E58B9B')}${lines('M-90 -30Q-60 -50 -50 -20M-20 -70Q0 -40 30 -56M60 -50Q96 -40 88 -10M-20 60Q-10 40 -30 34M100 30L132 84', 4)}${ball(-34, 6, 18, '#FFFFFF')}${ball(34, 6, 18, '#FFFFFF')}${dot(-32, 8, 6)}${dot(32, 8, 6)}<ellipse cx="0" cy="36" rx="11" ry="8" fill="${ink}"/></g>`).join('') + [0, 360].map((y) => `${area(`M440 ${y + 210}Q560 ${y + 120} 700 ${y + 190}V${y + 270}H440Z`, y ? '#4A5660' : '#EDF2F5')}<g transform="translate(590 ${y + 196})">${ball(0, 0, 36, y ? '#5E5A5C' : skin)}${area('M-37 0Q-48 -46 0 -44Q52 -46 42 40Q28 30 32 -6Q14 -24 -6 -22Q-28 -20 -37 0Z', '#2B2B33')}${y ? ball(-12, -2, 9, '#FFFFFF') + ball(14, -2, 9, '#FFFFFF') + dot(-12, -2, 4) + dot(14, -2, 4) : lines('M-18 -2Q-11 4 -4 -2M8 -2Q15 4 22 -2', 4)}${lines('M-6 18H12', 4)}</g>${area(`M365 ${y + 355}V${y + 262}Q520 ${y + 220} 715 ${y + 250}V${y + 355}Z`, y ? '#3B4650' : '#C9D3DA')}`).join('') + area('M20 20H330V130H130L110 160L104 130H20Z', '#FFFFFF') + area('M380 20H600V120H540L560 150L510 120H380Z', '#FFFFFF') + area('M20 380H330V490H130L110 520L104 490H20Z', '#FFFFFF') + lines('M360 0V720M0 360H720', 8),
    words: [[25, 24, 300, 102, 'Are you asleep?', 26], [385, 24, 210, 92, 'Yes. Be quiet.', 24], [25, 384, 300, 102, 'Did you save that file?', 26]]
  },
  {
    id: 'into-the-hedge', name: 'Into the hedge', keywords: 'bush disappear back away awkward four panels', width: 720, height: 800,
    art: [[0, 0], [360, 0], [0, 340], [360, 340]].map(([x, y], i) => {
      const leaves = (d: string) => area(d, '#5FA35B')
      return `<g transform="translate(${x} ${y})">${plain(0, 0, 360, 340, '#5FA35B')}${plain(0, 0, 360, 36, '#A9774A')}${lines('M40 90L52 78L64 92M280 80L292 68L304 82M60 240L72 228L84 242M300 200L312 188L324 202', 3)}<g transform="translate(180 130) scale(1.25)">${person(0, 0, '#FFFFFF', i < 2 ? 'flat' : 'shocked', 'M-32 62L-46 120M32 62L46 120', shortHair)}</g>${i === 1 ? leaves('M250 340L236 300L250 270L232 240L246 206L230 190L260 176H360V340Z') : ''}${i === 2 ? leaves('M0 340V190L70 180L120 196L140 180L150 210L140 240L156 270L144 340ZM360 340V190L290 180L240 196L220 180L212 210L222 240L206 270L218 340Z') : ''}${i === 3 ? leaves('M0 340V60L90 60L120 80L138 70L142 100L134 130L150 150L144 168L180 176L214 168L212 150L226 130L218 100L224 70L240 82L270 60H360V340Z') : ''}</g>`
    }).join('') + lines('M360 0V680M0 340H720M0 680H720', 6) + plain(0, 683, 720, 117, '#FFFFFF'),
    words: [[20, 690, 680, 100, 'Me, when someone asks who broke it', 34]]
  },
  {
    id: 'once-again', name: 'Asking once again', keywords: 'I am once again asking winter coat request favour', width: 640, height: 640,
    art: plain(0, 0, 640, 640, '#DCEAF4') + plain(0, 330, 640, 310, '#C9CFB8') + area('M0 430Q160 380 340 420L260 640H0Z', '#EDF2F5') + lines('M90 340V150M90 220L50 170M90 200L130 150M560 340V120M560 200L520 150M560 180L600 130', 9) + block(410, 250, 110, 90, '#B7C3CC') + area('M400 252L465 205L530 252Z', '#5F7480') + `<g transform="translate(320 270) scale(2.1)">${area('M-40 42H40Q66 48 74 84L84 180H-84L-74 84Q-66 48 -40 42Z', '#7A7358')}${lines('M0 60V180M-20 100H-44V130H-20ZM44 100H20V130H44Z', 3)}${ball(0, 0, 36, skin)}${area('M-37 -2Q-46 -34 -22 -36Q0 -52 22 -36Q46 -34 37 -2Q32 -20 18 -26Q0 -32 -18 -26Q-32 -20 -37 -2Z', '#FFFFFF')}${area('M-46 44Q-30 26 0 40Q30 26 46 44L40 64Q0 48 -40 64Z', '#8D8568')}${lines('M-24 -8H-4V6H-24ZM4 -8H24V6H4ZM-4 -2H4', 2)}${dot(-14, -1, 3)}${dot(14, -1, 3)}${lines('M-8 20Q0 16 8 20', 3)}</g>` + plain(0, 510, 640, 130, ink),
    words: [[40, 518, 560, 50, 'I am once again asking', 34, '#FFFFFF'], [40, 568, 560, 60, 'for you to fill in your timesheet', 28, '#FFFFFF']]
  },
  {
    id: 'take-my-money', name: 'Take my money', keywords: 'shut up buy cash want it now', width: 680, height: 680,
    art: plain(0, 0, 680, 680, '#C5D6D4') + plain(0, 0, 680, 100, ink) + plain(0, 580, 680, 100, ink) + `<g transform="translate(210 320) scale(2.1)">${area('M-44 42H40Q56 50 62 74L110 66L112 92L62 104L64 124H-92L-84 76Q-70 48 -44 42Z', red)}${area('M-22 42H18L10 124H-26Z', '#FFFFFF')}${ball(0, 0, 38, skin)}${area('M-39 6Q-52 -20 -36 -34L-44 -48L-22 -46L-16 -66L4 -50L22 -68L28 -48Q48 -44 38 -16Q20 -28 -10 -22Q-30 -18 -39 6Z', '#E8813A')}${dot(6, -4, 4)}${dot(26, -4, 4)}${lines('M-4 -16L12 -10M34 -16L20 -10', 3)}${area('M-2 14H28Q24 32 12 30Q0 28 -2 14Z', '#8F2F22')}</g>` + `<g transform="translate(480 440)">${[-50, -30, -10, 12, 34].map((angle) => `<g transform="rotate(${angle})">${block(-30, -210, 60, 190, '#7FB57A', 3)}${ball(0, -130, 16, '#A9CFA3')}</g>`).join('')}${area('M-44 -52Q-50 -74 -20 -70H34Q56 -60 50 -30Q52 20 16 34H-24Q-52 20 -44 -52Z', skin)}${lines('M-6 -44H48M-4 -20H50M-4 4H44', 4)}</g>`,
    words: [[20, 15, 640, 70, 'YOUR NEW FEATURE LOOKS GREAT', 34, '#FFFFFF'], [20, 595, 640, 70, 'TAKE MY MONEY', 42, '#FFFFFF']]
  },
  {
    id: 'fancy-bear', name: 'The fancier version', keywords: 'bear tuxedo classy polite posh two rows', width: 720, height: 520,
    art: plain(0, 0, 720, 520, '#FFFFFF') + [0, 260].map((y) => `${plain(0, y, 310, 260, '#B7C3CC')}${area(`M20 ${y + 260}Q10 ${y + 40} 150 ${y + 30}Q300 ${y + 40} 296 ${y + 260}Z`, '#4F79A6')}<g transform="translate(160 ${y + 120})">${area('M-90 140Q-90 60 -40 54H40Q90 60 90 140Z', y ? '#2B3640' : red)}${y ? area('M-22 54L0 140L22 54Z', '#FFFFFF') + area('M0 70L-24 58V84ZM0 70L24 58V84Z', '#2B3640') : ''}${ball(-42, -52, 20, '#C68A45')}${ball(42, -52, 20, '#C68A45')}<ellipse cx="0" cy="0" rx="62" ry="60" fill="#C68A45"/><ellipse cx="0" cy="22" rx="30" ry="22" fill="#E3B878"/><ellipse cx="0" cy="10" rx="10" ry="7" fill="${ink}"/>${y ? lines('M-34 -12Q-24 -4 -14 -12M14 -12Q24 -4 34 -12M-38 -30Q-26 -40 -12 -32M12 -32Q26 -40 38 -30M-16 28Q2 42 18 26', 4) : lines('M-34 -10H-14M14 -10H34M-12 32H12', 4)}</g>`).join('') + lines('M0 260H720M310 0V520'),
    words: [[330, 20, 370, 220, 'I drew some boxes', 32], [330, 280, 370, 220, 'I designed the architecture', 32]]
  },
  {
    id: 'wall-of-clues', name: 'Wall of clues', keywords: 'conspiracy explain red string crazy theory board', width: 800, height: 560,
    art: plain(0, 0, 800, 560, '#8A7358') + [[30, 30, 110, 140], [160, 20, 90, 110], [270, 40, 120, 150], [410, 20, 100, 130], [530, 40, 120, 90], [670, 20, 100, 150], [40, 200, 90, 120], [470, 170, 110, 140], [600, 160, 90, 120], [700, 200, 80, 120], [420, 330, 90, 110], [540, 330, 120, 100]].map(([x, y, w, h], i) => `<g transform="rotate(${(i % 3) * 3 - 3} ${x! + 50} ${y! + 60})">${block(x!, y!, w!, h!, i % 4 === 2 ? '#CFE3F1' : i % 5 === 4 ? yellow : '#FFFFFF')}${lines(`M${x! + 14} ${y! + 24}H${x! + w! - 14}M${x! + 14} ${y! + 44}H${x! + w! - 14}M${x! + 14} ${y! + 64}H${x! + w! - 34}`, 3)}</g>`).join('') + `<path d="M80 100L320 110L460 70L720 90L640 220L520 240L330 60M520 240L460 380L600 370L740 250M80 260L200 70" fill="none" stroke="#C8102E" stroke-width="5"/>` + [[80, 100], [320, 110], [460, 70], [720, 90], [640, 220], [520, 240], [460, 380], [600, 370], [740, 250], [80, 260], [200, 70]].map(([x, y]) => ball(x!, y!, 7, '#C8102E')).join('') + `<g transform="translate(270 280) scale(1.5)">${person(0, 0, blue, 'shocked', 'M-32 62L-78 30L-66 -14M32 62L92 46L130 14', shortHair)}${area('M-5 42H5L9 110L0 122L-9 110Z', '#5B4636')}${lines('M-22 -20L-8 -26M22 -20L8 -26', 4)}</g>` + plain(0, 478, 800, 82, '#4A3B2C'),
    words: [[40, 486, 720, 66, 'Me, explaining how the build works', 32, '#FFFFFF']]
  },
  {
    id: 'confusing-maths', name: 'Doing the maths', keywords: 'calculating confused lady formulas thinking', width: 720, height: 600,
    art: [[0, 0], [360, 0], [0, 260], [360, 260]].map(([x, y], i) => `${plain(x!, y!, 360, 260, ['#C9D3DA', '#B7C3CC', '#D8CFC3', '#C4CED6'][i]!)}<g transform="translate(${x! + 180 + (i % 2 ? -26 : 20)} ${y! + 130}) scale(1.7)">${area('M-60 80Q-44 40 0 40Q44 40 60 80Z', '#5B6A75')}${ball(0, 0, 36, skin)}${area('M-36 44Q-54 -46 0 -44Q54 -46 36 44Q28 30 32 2Q18 -22 0 -24Q-18 -22 -32 2Q-28 30 -36 44Z', '#E2C27A')}${i % 2 ? dot(3, -3) + dot(22, -3) : dot(-20, -3) + dot(0, -3)}${lines(i < 2 ? 'M-10 17Q0 12 10 17M-22 -16L-6 -12M22 -16L6 -12' : 'M-10 16H10M-22 -13L-6 -18M22 -13L6 -18', 3)}</g>`).join('') + `<path d="M60 70A34 34 0 1 1 59 70M60 104H94M620 40L580 120A40 12 0 0 0 660 120ZM620 40V120M40 440L110 440L110 360ZM98 440V428H110M600 320V430H700M600 420Q640 420 650 370T700 330" fill="none" stroke="#FFFFFF" stroke-width="5"/>` + plain(0, 520, 720, 80, '#FFFFFF') + lines('M360 0V520M0 260H720M0 520H720', 4),
    words: [[10, 180, 120, 60, 'A = πr²', 22, '#FFFFFF'], [580, 180, 130, 60, 'V = ⅓πr²h', 20, '#FFFFFF'], [4, 460, 132, 50, 'a² + b² = c²', 18, '#FFFFFF'], [590, 450, 120, 50, 'x = ?', 24, '#FFFFFF'], [20, 528, 680, 64, 'Me, splitting the lunch bill', 32]]
  },
  {
    id: 'long-blink', name: 'The blink', keywords: 'blinking surprised speechless reaction three panels', width: 780, height: 420,
    art: [0, 1, 2].map((i) => `${plain(i * 260, 0, 260, 310, '#7F94A8')}${ball(i * 260 + 225, 60, 12, '#DCEAF4')}${ball(i * 260 + 236, 130, 9, '#DCEAF4')}<g transform="translate(${i * 260 + 120} 150) scale(2.4)">${area('M-54 66Q-40 40 0 40Q40 40 54 66Z', blue)}${ball(0, 0, 38, skin)}${area('M-39 -2Q-44 -44 0 -44Q44 -44 39 -2Q26 -26 0 -24Q-26 -26 -39 -2Z', '#C99A5B')}${i === 1 ? lines('M-20 0Q-12 6 -4 0M10 0Q18 6 26 0M-20 -12H-6M12 -12H26', 3) : dot(-11, -1, 4) + dot(19, -1, 4) + lines(i ? 'M-22 -14Q-12 -20 -4 -14M12 -16Q20 -22 28 -14' : 'M-20 -12H-6M12 -12H26', 3)}${lines('M4 2L10 11H3M-6 22H14', 3)}</g>`).join('') + lines('M260 0V310M520 0V310M0 310H780', 5) + plain(0, 313, 780, 107, '#FFFFFF'),
    words: [[20, 320, 740, 90, '“It’s only a small change”', 34]]
  },
  {
    id: 'same-hero', name: 'You? You!', keywords: 'pointing at each other identical twins same hero', width: 800, height: 580,
    art: plain(0, 0, 800, 500, '#E3C9B8') + plain(0, 390, 800, 110, '#A9A0B5') + block(40, 90, 210, 230, '#3F4A54', 10) + ball(110, 330, 44, '#2B3640') + ball(110, 330, 18, grey) + block(660, 250, 120, 140, '#D9A862') + lines('M660 250L780 390M780 250L660 390', 5) + [[280, 1], [540, -1]].map(([x, s]) => `<g transform="translate(${x} 180) scale(${s} 1)">${area('M-26 120H26L40 270H12L0 170L-14 270H-42Z', '#4F79A6')}${area('M-26 40H26Q40 42 42 62L32 130H-32L-42 62Q-40 42 -26 40Z', green)}${lines('M-32 62L-54 96L-24 116M32 62L104 58', 11)}${area('M100 48L132 54L102 66Z', skin)}${ball(0, 0, 36, green)}${area('M-6 -12Q10 -22 22 -8Q12 6 -4 2ZM-32 -8Q-20 -20 -12 -10Q-14 2 -26 2Z', '#FFFFFF')}${area('M-4 54L10 64L2 72L12 88L-8 74L2 66Z', yellow)}</g>`).join(''),
    words: [[165, 15, 230, 60, 'My notes', 28], [425, 15, 230, 60, 'Your notes', 28], [60, 505, 680, 70, 'Both wrong in the same way', 32]]
  },
  {
    id: 'more-excited', name: 'More and more excited', keywords: 'amazed reaction four rows levels chair glowing eyes', width: 640, height: 880,
    art: plain(0, 0, 640, 880, '#FFFFFF') + [0, 1, 2, 3].map((i) => `${plain(340, i * 220, 300, 220, ['#C9D3DA', '#B7C3CC', '#A6B4BF', red][i]!)}<g transform="translate(${490 - i * 4} ${i * 220 + 100 + i * 4}) rotate(${i === 2 ? -14 : 0}) scale(${1.3 + i * 0.16})">${block(-66, -10, 132, 110, '#3F4A54', 22)}${area('M-26 40H26Q40 42 46 62L50 90H-50L-46 62Q-40 42 -26 40Z', i === 3 ? '#B3423A' : '#A8977C')}${ball(0, 0, 36, i === 3 ? '#F2A39A' : skin)}${area('M-37 -4Q-40 -42 0 -42Q40 -42 37 -4Q24 -26 0 -24Q-24 -26 -37 -4Z', '#8A8178')}${i === 3 ? ball(-13, -4, 9, '#FFFFFF') + ball(13, -4, 9, '#FFFFFF') + lines('M-34 -4H8M-8 -4H34M-13 -24V16M13 -24V16', 2) : dot(-13, -4, 3 + i) + dot(13, -4, 3 + i)}${i === 0 ? lines('M-8 16H10', 4) : `<ellipse cx="0" cy="18" rx="${5 + i * 2}" ry="${3 + i * 4}" fill="#8F2F22"/>`}</g>`).join('') + lines('M0 220H640M0 440H640M0 660H640M340 0V880'),
    words: [[20, 20, 300, 180, 'It works', 32], [20, 240, 300, 180, 'On the first try', 32], [20, 460, 300, 180, 'On every computer', 32], [20, 680, 300, 180, 'And I know why', 32]]
  },
  {
    id: 'two-views', name: 'Two sides of the bus', keywords: 'bus window sad happy view same thing outlook', width: 800, height: 520,
    art: plain(0, 0, 800, 520, '#B7C3CC') + area('M0 60L230 100V330L0 420Z', '#5F6B62') + lines('M40 110L80 180L50 250L100 320M130 120L160 200L130 270L180 330', 5) + area('M800 60L570 100V330L800 420Z', '#F7D9A0') + area('M570 250L640 190L700 240L760 180L800 220V420L570 330Z', '#9CCB9A') + ball(700, 140, 30, yellow) + block(270, 110, 260, 170, '#DCEAF4', 10) + area('M270 240Q340 190 400 230T530 220V280H270Z', '#9CCB9A') + area('M340 330H460L540 520H260Z', '#8A98A3') + [[120, 230, '#8C7BB5', 'sad'], [650, 220, yellow, 'right']].map(([x, y, shirt, face]) => person(x as number, y as number, shirt as string, face as 'sad' | 'right', 'M-32 62L-46 120M32 62L46 120', shortHair)).join('') + block(30, 320, 200, 200, '#4F79A6', 24) + block(570, 310, 200, 210, '#4F79A6', 24) + block(240, 290, 80, 90, '#6E93BA', 14) + block(480, 290, 80, 90, '#6E93BA', 14),
    words: [[20, 105, 230, 74, '“It’s nearly done”', 26, '#FFFFFF'], [545, 6, 250, 60, '“It’s nearly done”', 26]]
  },
  {
    id: 'empty-stand', name: 'If I had one', keywords: 'trophy pedestal this is where I would put my missing', width: 720, height: 800,
    art: [0, 400].map((y) => `${plain(0, y, 720, 400, y ? '#A8862F' : '#D9B24A')}${plain(0, y + 310, 720, 90, '#8F3B33')}${[330, 460, 590].map((x) => area(`M${x} ${y}L${x - 60} ${y + 310}H${x + 60}Z`, y ? '#C2A04A' : '#F5D988') + block(x - 20, y, 40, 26, '#5F6B72', 4)).join('')}${block(400, y + 200, 120, 130, '#FFFFFF')}${block(384, y + 184, 152, 22, '#EDF2F5', 3)}${lines(`M340 ${y + 230}V${y + 350}M580 ${y + 230}V${y + 350}`, 9)}${ball(340, y + 224, 10, yellow)}${ball(580, y + 224, 10, yellow)}${lines(`M340 ${y + 244}Q460 ${y + 320} 580 ${y + 244}`, 6)}<g transform="translate(150 ${y + 170}) scale(1.7)">${person(0, 0, '#FFFFFF', y ? 'cross' : 'happy', y ? 'M-32 62L-10 96L20 84M32 62L60 90L84 74' : 'M-32 62L-50 120M32 62L88 30', shortHair)}${area('M-6 42H6L9 92L0 102L-9 92Z', ink)}${y ? `<ellipse cx="0" cy="17" rx="16" ry="11" fill="#8F2F22"/>` : ''}</g>${plain(0, y + 344, 720, 56, ink)}`).join(''),
    words: [[20, 344, 680, 56, 'This is where I’d put the test results', 30, '#FFFFFF'], [20, 744, 680, 56, 'If I had any!', 34, '#FFFFFF']]
  },
  {
    id: 'oh-no-anyway', name: 'Oh no! Anyway…', keywords: 'do not care ignore moving on host audience two panels', width: 640, height: 720,
    art: [0, 360].map((y) => `${plain(0, y, 640, 360, '#3B2F33')}${[[60, 90], [180, 60], [290, 100], [560, 80], [620, 190], [40, 230]].map(([x, dy]) => `<g transform="translate(${x} ${y + dy!}) scale(.7)" opacity="1">${area('M-50 90Q-46 34 0 34Q46 34 50 90Z', '#4F5B66')}${ball(0, 0, 30, '#A58C7C')}</g>`).join('')}<g transform="translate(420 ${y + 150}) scale(1.9)">${area('M-40 42H40Q66 48 74 84L80 112H-80L-74 84Q-66 48 -40 42Z', '#22303B')}${area('M-16 42L0 84L16 42Z', blue)}${ball(0, 0, 36, skin)}${area('M-38 0Q-48 -26 -34 -34Q-26 -52 -8 -44Q8 -56 20 -42Q44 -40 38 0Q32 -22 16 -24Q-10 -28 -24 -20Q-32 -14 -38 0Z', '#A79C8C')}${dot(-12, -4, 3)}${dot(12, -4, 3)}${y ? lines('M-20 -13H-6M6 -16L20 -12M-10 16Q2 20 12 12', 3) : lines('M-20 -10L-6 -16M20 -10L6 -16', 3) + `<ellipse cx="0" cy="17" rx="8" ry="6" fill="#8F2F22"/>`}</g>`).join('') + block(20, 40, 230, 150, '#FFFFFF', 6) + block(20, 400, 230, 150, '#FFFFFF', 6) + lines('M0 360H640', 6),
    words: [[30, 48, 210, 134, 'The printer is broken', 26], [30, 408, 210, 134, 'Sending it by email', 26], [180, 285, 440, 65, 'OH NO!', 44, '#FFFFFF'], [180, 645, 440, 65, 'ANYWAY…', 44, '#FFFFFF']]
  },
  {
    id: 'quiz-question', name: 'Quiz question', keywords: 'millionaire game show answers a b c d sweating question', width: 800, height: 560,
    art: plain(0, 0, 800, 560, '#101C3C') + plain(0, 210, 800, 20, '#27409A') + plain(0, 330, 800, 230, '#0B1430') + `<g transform="translate(390 170) scale(2.2)">${area('M-44 42H44Q70 50 80 100L84 130H-84L-80 100Q-70 50 -44 42Z', '#B08A4E')}${area('M-16 42L0 72L16 42Z', '#CFE3F1')}${ball(0, 0, 38, '#8D5B3E')}${ball(36, 4, 8, '#8D5B3E')}${ball(-18, -6, 9, '#FFFFFF')}${ball(8, -6, 9, '#FFFFFF')}${dot(-22, -3, 4)}${dot(4, -3, 4)}${lines('M-28 -20L-12 -22M2 -22L18 -20', 3)}${area('M-24 18Q-6 4 14 18L10 24Q-6 16 -20 24Z', ink)}${area('M30 -30Q22 -18 30 -12Q38 -18 30 -30Z', blue)}</g>` + `<path d="M0 385H800M0 460H800M0 523H800" fill="none" stroke="#6FB4F2"/>` + area('M70 385L105 345H695L730 385L695 425H105Z', '#142C7A') + [[60, 460], [410, 460], [60, 523], [410, 523]].map(([x, y]) => area(`M${x} ${y}L${x! + 24} ${y! - 26}H${x! + 306}L${x! + 330} ${y}L${x! + 306} ${y! + 26}H${x! + 24}Z`, '#142C7A')).join(''),
    words: [[110, 350, 580, 70, 'What did I name the file?', 30, '#FFFFFF'], [90, 436, 270, 48, 'A: final', 22, '#F5D36B'], [440, 436, 270, 48, 'B: final 2', 22, '#F5D36B'], [90, 499, 270, 48, 'C: final final', 22, '#F5D36B'], [440, 499, 270, 48, 'D: use this one', 22, '#F5D36B']]
  },
  {
    id: 'everywhere', name: 'They’re everywhere', keywords: 'x x everywhere two friends arm around looking pointing toys', width: 800, height: 520,
    art: plain(0, 0, 800, 520, '#CFE3F1') + plain(0, 400, 800, 120, '#C9A27A') + block(30, 40, 200, 360, '#F4F7F9') + block(60, 70, 140, 130, '#EDF2F5') + block(60, 230, 140, 140, '#EDF2F5') + lines('M0 400H800') + `<g transform="translate(300 230) scale(1.4)">${person(0, 0, yellow, 'sad', 'M-32 62L-48 120M32 62L48 120')}${area('M-26 44L-8 44L-14 128H-34ZM26 44L8 44L14 128H34Z', '#8A5A33')}${area('M-62 -22Q0 -48 62 -22Q50 -12 34 -16H-34Q-50 -12 -62 -22Z', '#8A5A33')}${area('M-30 -24Q-28 -62 -8 -56Q0 -50 8 -56Q28 -62 30 -24Q0 -36 -30 -24Z', '#8A5A33')}</g>` + `<g transform="translate(490 220) scale(1.5)">${lines('M-32 64L-110 58', 13)}${area('M-34 38H34Q54 44 54 72L46 134H-46L-54 72Q-54 44 -34 38Z', '#EDF2F5')}${block(-26, 60, 52, 26, green, 5)}${dot(-14, 73, 5, red)}${dot(0, 73, 5, yellow)}${dot(14, 73, 5, blue)}${lines('M44 60L92 20L104 -30', 13)}${lines('M104 -30L96 -50M104 -30L110 -52M104 -30L122 -42', 6)}<circle cx="0" cy="-2" r="46" fill="#DCEAF4"/>${ball(0, 0, 33, skin)}${faces.right}${lines('M-24 -30Q0 -44 24 -30', 5)}</g>`,
    words: [[250, 14, 330, 80, 'Memes', 42], [120, 425, 560, 80, 'Memes everywhere', 40]]
  },
  {
    id: 'explaining', name: 'Trying to explain', keywords: 'me explaining to my mum sofa blanket listening confused', width: 760, height: 620,
    art: plain(0, 0, 760, 620, '#FFFFFF') + plain(0, 150, 380, 470, '#D9C3BE') + plain(380, 150, 380, 470, '#EFE6D2') + block(20, 170, 70, 180, '#7F94A8') + `<g transform="translate(180 290) scale(1.7)">${area('M-44 42H40Q58 48 62 80L70 196H-72L-66 80Q-62 48 -44 42Z', '#FFFFFF')}${area('M14 42H40Q58 48 62 80L70 196H22Z', '#33414D')}${lines('M-58 78L-76 118L-22 104M60 78L78 116L40 106', 9)}${ball(-18, 102, 9, '#8D5B3E')}${ball(36, 104, 9, '#8D5B3E')}${ball(0, 0, 36, '#8D5B3E')}${area('M-37 -6Q-40 -46 0 -46Q40 -46 37 -6Q0 -30 -37 -6Z', '#E0A15A')}${faces.sad}</g>` + area('M380 400Q400 360 470 370H760V620H380Z', '#B98C5E') + `<g transform="translate(610 380) scale(1.5)">${area('M-40 50Q-62 -48 0 -46Q62 -48 44 50Z', '#3A2E38')}${ball(0, 0, 35, '#8D5B3E')}${area('M-35 -6Q-26 -36 4 -34Q34 -32 35 -4Q20 -22 -4 -22Q-24 -20 -35 -6Z', '#3A2E38')}${dot(-16, -6)}${dot(6, -6)}${lines('M-14 16H8M-24 -16H-10M2 -16H16', 3)}</g>` + area('M395 620Q400 480 520 450Q640 420 745 470V620Z', '#2F4F7F') + `<path d="M470 520L478 538H498L482 550L488 570L470 558L452 570L458 550L442 538H462ZM610 490L618 508H638L622 520L628 540L610 528L592 540L598 520L582 508H602ZM700 560L706 574H720L709 584L713 600L700 591L687 600L691 584L680 574H694ZM560 570L566 584H580L569 594L573 610L560 601L547 610L551 594L540 584H554Z" fill="none" stroke="#FFFFFF" stroke-width="3"/>` + lines('M380 150V620M0 150H760', 5),
    words: [[15, 10, 350, 130, 'Me, explaining what I do at work', 30], [395, 10, 350, 130, 'My family', 32]]
  },
  {
    id: 'it-is-free', name: 'It’s free', keywords: 'free real estate smiling whisper offer advert', width: 640, height: 520,
    art: plain(0, 0, 640, 520, '#DDE1E5') + `<g transform="translate(290 220) rotate(-6) scale(4)">${area('M-60 66Q-44 38 0 38Q44 38 60 66V90H-60Z', blue)}${area('M-26 38L-6 66L-34 60ZM26 38L6 66L34 60Z', '#FFFFFF')}${ball(-36, 4, 8, skin)}${ball(0, 0, 37, skin)}${area('M-38 -2Q-48 -46 0 -46Q46 -46 38 -8Q28 -30 0 -30Q-22 -30 -30 -12V22Q-40 18 -38 -2Z', '#8A6B4A')}${lines('M-21 -4Q-14 -9 -7 -4M9 -4Q16 -9 23 -4M-22 -15Q-14 -20 -6 -16M8 -16Q16 -20 24 -15', 2)}${dot(-14, -3, 2.5)}${dot(16, -3, 2.5)}${lines('M2 0L6 9H0M-15 15Q2 28 19 14M-18 12L-14 16M21 11L18 16', 2)}</g>` + plain(0, 430, 640, 90, ink),
    words: [[20, 435, 600, 80, 'It’s free meeting space', 40, '#F5D36B']]
  },
  {
    id: 'cheerful-gloomy', name: 'Cheerful, then gloomy', keywords: 'uncanny dark happy scared two panels before after', width: 760, height: 600,
    art: plain(0, 0, 760, 600, '#FFFFFF') + plain(0, 170, 380, 430, '#B9B3A6') + plain(380, 170, 380, 430, '#20242A') + [[190, skin, yellow, ink], [570, '#A9AEB3', '#3A3F45', '#101317']].map(([x, face, hair, shade], i) => `<g transform="translate(${x} 370) scale(3)">${area('M-34 -20Q-30 -46 0 -46Q30 -46 34 -20Q40 20 34 44Q28 62 0 62Q-28 62 -34 44Q-40 20 -34 -20Z', face as string)}${area('M-36 -14Q-40 -54 0 -54Q38 -54 36 -14Q24 -36 0 -36Q-24 -36 -36 -14Z', hair as string)}${i ? area('M-26 -14Q-14 -24 -4 -12Q-6 4 -16 4Q-26 0 -26 -14ZM26 -14Q14 -24 4 -12Q6 4 16 4Q26 0 26 -14Z', shade as string) + dot(-14, -6, 2.5, '#FFFFFF') + dot(14, -6, 2.5, '#FFFFFF') + lines('M-16 -30Q0 -34 16 -30M0 -4L4 12H-3M-16 28Q0 34 16 26M-24 14L-18 30M24 14L18 30', 2) : ball(-13, -8, 7, '#FFFFFF') + ball(13, -8, 7, '#FFFFFF') + dot(-13, -8, 3) + dot(13, -8, 3) + lines('M-22 -22Q-14 -28 -6 -21M6 -21Q14 -28 22 -22M0 -4L4 12H-3M-18 24Q0 42 18 24', 2)}</g>`).join('') + lines('M380 170V600M0 170H760', 5),
    words: [[15, 15, 350, 145, 'Someone else’s computer updates', 30], [395, 15, 350, 145, 'My computer updates', 30]]
  },
  {
    id: 'bad-luck', name: 'Bad luck', keywords: 'unlucky brian school photo jumper unfortunate', width: 600, height: 640,
    art: plain(0, 0, 600, 640, '#5A4B8A') + `<ellipse cx="300" cy="280" rx="260" ry="240" fill="#7566A8" stroke="none"/>` + `<g transform="translate(300 270) scale(2.6)">${area('M-34 42H34Q62 50 68 84L74 130H-74L-68 84Q-62 50 -34 42Z', blue)}${area('M-30 44L0 78L30 44Q48 48 46 80L50 130H-50L-46 80Q-48 48 -30 44Z', '#A8323A')}<path d="M-34 62V130M-18 62V130M18 62V130M34 62V130M-47 92H47M-49 114H49" fill="none" stroke="#F5D36B" stroke-width="1.5"/>${area('M-22 38L0 62L-24 58ZM22 38L0 62L24 58Z', '#CFE3F1')}${ball(-35, 2, 7, skin)}${ball(35, 2, 7, skin)}${ball(0, 0, 35, skin)}${area('M-37 -4Q-44 -44 -6 -46Q44 -48 37 -4Q30 -20 12 -22Q-14 -16 -24 -24Q-32 -18 -37 -4Z', '#D9954F')}${dot(-12, -4, 3)}${dot(12, -4, 3)}${lines('M-19 -13Q-12 -17 -6 -13M6 -13Q12 -17 19 -13M0 0L3 8H-2', 2)}${area('M-15 13H16Q12 28 0 28Q-12 28 -15 13Z', '#FFFFFF')}${lines('M-13 19H14M-7 16V22M0 16V22M7 16V22', 2)}</g>` + plain(0, 550, 600, 90, ink) + plain(0, 0, 600, 80, ink),
    words: [[20, 5, 560, 70, 'SAVES EVERY FIVE MINUTES', 34, '#FFFFFF'], [20, 555, 560, 80, 'IN THE WRONG FILE', 38, '#FFFFFF']]
  },
  {
    id: 'behind-the-tree', name: 'Waiting for my chance', keywords: 'rubbing hands tree yellow suit eager lurking', width: 640, height: 720,
    art: plain(0, 0, 640, 720, '#FFFFFF') + plain(0, 150, 640, 570, '#CFE3E0') + ball(520, 260, 60, '#DDEBD3') + ball(590, 360, 44, '#F6E3B5') + `<g transform="translate(350 330) scale(2.3)">${area('M-40 42H40Q64 50 70 86L78 170H-78L-70 86Q-64 50 -40 42Z', yellow)}${area('M-14 42L0 84L14 42Z', '#8D5B3E')}${lines('M14 42L0 84V170M-14 42L0 84', 2)}${ball(35, 4, 7, '#8D5B3E')}${ball(0, 0, 36, '#8D5B3E')}${area('M-36 -6Q-36 -40 0 -40Q36 -40 36 -6Q28 -24 0 -26Q-28 -24 -36 -6Z', '#2B2B33')}${lines('M-20 -5H-8M6 -5H18M-20 -14H-8M6 -14H18', 3)}${area('M-15 14Q0 6 14 14L16 26Q0 40 -17 26Z', '#2B2B33')}<path d="M-7 20H7" fill="none" stroke="#E58B7B" stroke-width="4"/>${area('M56 92Q54 126 14 128L8 114Q34 108 36 88Z', yellow)}${area('M-24 100Q-4 86 18 96Q24 104 14 110L-18 118Q-32 112 -24 100Z', '#8D5B3E')}${area('M-16 112Q4 104 20 112Q22 122 10 128L-12 130Q-24 122 -16 112Z', '#8D5B3E')}</g>` + area('M40 150Q70 420 30 720H250Q200 420 230 150Z', '#7A5C44') + lines('M90 160Q110 420 84 710M140 160Q150 420 140 710M190 160Q180 420 200 710M110 300L124 330M160 480L172 520', 4) + lines('M0 150H640', 5),
    words: [[20, 10, 600, 130, 'Me, waiting for someone to say “cake”', 34]]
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
