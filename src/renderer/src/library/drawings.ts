import { box, circle, dot, line, plot, shape, solid, thin, waves, type Category, type SymbolItem } from './drawing'

type Drawing = readonly [id: string, name: string, keywords: string, art: string]

const screen = (x: number, y: number, w: number, h: number) => box(x, y, w, h, 2)
const cabinet = box(10, 38, 80, 48, 4) + line('M22 86V92M78 86V92')

const radio: Drawing[] = [
  ['handheld-radio', 'Handheld radio', 'walkie-talkie vhf uhf', line('M36 34V6') + box(30, 34, 40, 60, 5) + screen(38, 42, 24, 14) + line('M40 66H60M40 74H60M40 82H60M60 34V28')],
  ['manpack-radio', 'Manpack radio', 'backpack tactical', line('M28 36C28 22 30 12 36 4') + cabinet + screen(18, 48, 26, 14) + circle(58, 56, 6) + circle(76, 56, 6) + line('M18 74H44M54 74H80')],
  ['receiver', 'Receiver', 'rx rack', cabinet + screen(18, 48, 34, 18) + circle(72, 58, 10) + line('M72 58L78 52M20 76H52') + line('M30 38V20M22 12L30 20L38 12')],
  ['transmitter', 'Transmitter', 'tx rack', cabinet + screen(18, 48, 34, 18) + circle(72, 58, 10) + line('M72 58L78 52M20 76H52') + line(`M50 38V22${waves(50, 20, [9, 17], 0, 45)}${waves(50, 20, [9, 17], 180, 45)}`) + dot(50, 20)],
  ['sdr', 'Software-defined radio', 'sdr usb dongle', box(26, 34, 48, 40, 4) + line('M40 34V8M60 34V8M50 74V94M34 64H66') + dot(40, 8) + dot(60, 8) + line(plot(40, (t) => [33 + 34 * t, 50 + 6 * Math.sin(t * 6 * Math.PI)]))],
  ['spectrum-analyser', 'Spectrum analyser', 'signal frequency measure', box(6, 20, 88, 62, 5) + screen(14, 28, 54, 44) + line('M16 66L24 64L28 54L32 65L40 62L44 34L48 63L56 60L60 48L64 65') + circle(81, 36, 5) + circle(81, 52, 5) + line('M76 66H86M20 82V90M80 82V90')],
  ['repeater', 'Repeater', 'relay mast', line(`M50 30L30 92M50 30L70 92M44 50H56M39 65H61M34 80H66M24 92H76${waves(50, 24, [12, 22, 32], 0, 38)}${waves(50, 24, [12, 22, 32], 180, 38)}`) + circle(50, 24, 5)],
  ['base-station', 'Base station', 'cell tower', line('M50 14L32 94M50 14L68 94M45 38L59 54M55 38L41 54M40 60L63 74M60 60L37 74M24 94H76') + box(30, 8, 8, 22, 2) + box(62, 8, 8, 22, 2) + line('M38 19H62')],
  ['jammer', 'Jammer', 'electronic attack ew ecm interference', cabinet + line('M50 38V24') + dot(50, 22, 4) + line('M62 22L68 10L74 32L80 12L86 30L92 18M38 22L32 10L26 32L20 12L14 30L8 18') + line('M26 50L42 74M42 50L26 74') + line('M56 54H80M56 62H80M56 70H72')],
  ['direction-finder', 'Direction finder', 'df bearing locate', circle(50, 54, 38) + line('M50 16V24M50 84V92M12 54H20M80 54H88') + solid('M50 54L72 26L58 60Z') + line('M50 54L36 76') + dot(50, 54, 3.5)],
  ['signal-detector', 'Signal detector', 'sensor esm warning', shape('M30 90L36 44H64L70 90Z') + line('M42 60H58M41 72H59') + circle(50, 34, 10) + line(waves(50, 34, [20, 29], 270, 50))],
  ['search-radar', 'Search radar', 'surveillance rotating', shape('M12 18Q50 44 88 18L84 34Q50 56 16 34Z') + line('M50 46V66M34 94L42 66H58L66 94M26 94H74M50 8V24') + dot(50, 8, 3)],
  ['tracking-radar', 'Tracking radar', 'fire control dish', shape('M58 8Q14 26 30 70Q36 36 58 8Z') + line('M52 16L72 44L34 58M33 60L48 74') + dot(72, 44, 4) + box(34, 74, 32, 12, 2) + line('M26 94H74M50 86V94')],
  ['radar-screen', 'Radar screen', 'ppi display', circle(50, 50, 42) + '<circle cx="50" cy="50" r="28"/><circle cx="50" cy="50" r="14"/>' + line('M50 8V92M8 50H92') + solid('M50 50L79 21A42 42 0 0 0 62 10Z') + dot(34, 36, 3) + dot(66, 68, 3)],
  ['satellite-terminal', 'Satellite terminal', 'satcom ground station', shape('M22 14Q18 64 72 68Q42 48 22 14Z') + line('M30 26L62 24L60 62M46 62L36 92M46 62L58 92M26 92H68') + dot(62, 24, 4) + line(waves(62, 24, [12, 21], 315, 35))],
  ['generator', 'Generator', 'power supply', box(8, 32, 84, 46, 4) + circle(32, 55, 14) + solid('M34 44L25 57H32L30 66L39 53H32Z') + line('M56 44H82M56 54H82M56 64H82M20 78V88M80 78V88M72 32V22H82')]
]

const vehicles: Drawing[] = [
  ['fighter-jet', 'Fighter jet', 'aircraft air force', shape('M50 4L55 26L58 40L92 64V72L58 66L57 80L70 90V95L50 91L30 95V90L43 80L42 66L8 72V64L42 40L45 26Z') + line('M50 18V34')],
  ['bomber', 'Flying wing', 'stealth bomber aircraft', shape('M50 22L96 66L82 74L70 64L60 74L50 66L40 74L30 64L18 74L4 66Z') + line('M44 40H56')],
  ['fixed-wing-uav', 'Fixed-wing drone', 'uav unmanned aircraft surveillance', shape('M50 8C56 8 56 20 55 36L96 40V48L55 52L53 78L66 84V90H34V84L47 78L45 52L4 48V40L45 36C44 20 44 8 50 8Z')],
  ['missile', 'Missile', 'rocket weapon', shape('M50 4C58 14 59 24 59 34V72L72 88V94L59 88H41L28 94V88L41 72V34C41 24 42 14 50 4Z') + line('M41 34H59M41 72H59')],
  ['sam-launcher', 'Missile launcher', 'sam air defence truck', shape('M16 54L70 16L78 27L24 65Z') + line('M20 60L74 21') + shape('M6 66H66V80H6Z') + shape('M66 56H82L94 68V80H66Z') + circle(20, 84, 8) + circle(42, 84, 8) + circle(80, 84, 8)],
  ['radar-truck', 'Radar truck', 'mobile surveillance', shape('M10 10H54V38H10Z') + line('M32 38V54M10 19H54M10 29H54M21 10V38M32 10V38M43 10V38') + shape('M4 54H62V78H4Z') + shape('M62 50H80L94 64V78H62Z') + circle(20, 82, 8) + circle(44, 82, 8) + circle(80, 82, 8)],
  ['armoured-carrier', 'Armoured carrier', 'apc ifv personnel', shape('M4 56L18 36H80L96 52L88 70H12Z') + box(36, 24, 24, 12, 2) + line('M60 29H84') + circle(20, 74, 8) + circle(40, 74, 8) + circle(60, 74, 8) + circle(80, 74, 8)],
  ['utility-vehicle', 'Utility vehicle', 'humvee jeep 4x4', shape('M4 68V50H24L34 30H72V50H96V68Z') + line('M52 30V68M24 50H72M80 50V20') + circle(24, 72, 10) + circle(76, 72, 10)],
  ['warship', 'Warship', 'destroyer frigate navy', shape('M4 62H96L84 84H16Z') + shape('M30 62V48H70V62Z') + shape('M42 48V34H58V48Z') + line('M50 34V10M40 18H60M14 62V54H24M70 54H84')]
]

const people: Drawing[] = [
  ['soldier', 'Soldier', 'troop infantry helmet', shape('M10 95V84C10 72 22 68 36 66H64C78 68 90 72 90 84V95Z') + shape('M34 40V48C34 60 42 66 50 66S66 60 66 48V40Z') + shape('M24 40C24 18 36 8 50 8S76 18 76 40L80 44H20Z') + line('M34 44C36 60 44 70 50 70S64 60 66 44M32 68V95M68 68V95')],
  ['rifleman', 'Rifleman', 'soldier standing infantry weapon', shape('M42 14A9 9 0 0 1 60 14L62 17H40Z') + shape('M43 17V20A8 8 0 0 0 59 20V17Z') + shape('M36 32H66L64 60H38Z') + shape('M38 60H64L66 94H54L51 70L48 94H36Z') + solid('M22 50L74 34L76 39L62 44L63 50L58 51L56 46L24 56Z')],
  ['radio-operator', 'Radio operator', 'soldier signaller rto', shape('M40 16A10 10 0 0 1 60 16L62 19H38Z') + shape('M41 19V23A9 9 0 0 0 59 23V19Z') + shape('M34 36H66L64 64H36Z') + shape('M36 64H64L66 95H54L50 74L46 95H34Z') + shape('M66 38H82V62H65Z') + line('M78 38C78 24 80 14 86 4M34 38L26 50L40 24')],
  ['sniper', 'Prone soldier', 'sniper marksman', shape('M30 56A9 9 0 0 1 48 56L49 60H28Z') + shape('M46 60L62 58L94 70V80H50L32 72Z') + solid('M4 62H40V67H4Z') + line('M14 67L8 80M14 67L20 80')],
  ['commander', 'Commander', 'officer leader', shape('M12 95V86C12 74 24 70 38 68H62C76 70 88 74 88 86V95Z') + shape('M34 38V48C34 60 42 67 50 67S66 60 66 48V38Z') + shape('M22 24L50 8L78 24L70 34H30Z') + line('M28 38H72M38 68L50 80L62 68') + solid('M50 16L52 20H56L53 23L54 27L50 25L46 27L47 23L44 20H48Z')],
  ['medic', 'Medic', 'medical first aid', shape('M10 95V84C10 72 22 68 36 66H64C78 68 90 72 90 84V95Z') + shape('M34 40V48C34 60 42 66 50 66S66 60 66 48V40Z') + shape('M24 40C24 18 36 8 50 8S76 18 76 40L80 44H20Z') + solid('M47 17H53V23H59V29H53V35H47V29H41V23H47Z')]
]

const terrain: Drawing[] = [
  ['hill', 'Hill', 'high ground slope', shape('M4 80C24 78 30 34 52 34S78 78 96 80Z') + line('M30 66C38 62 42 56 46 48M62 50C66 58 70 64 76 68')],
  ['mountains', 'Mountain range', 'ridge peaks', shape('M2 84L30 30L44 56L62 18L98 84Z') + line('M22 45L30 50L37 43M52 39L62 46L73 39')],
  ['ridge', 'Ridge line', 'high ground', line('M4 60L20 40L34 54L52 28L68 50L80 38L96 60M14 62L12 74M28 60L26 72M44 58L42 70M60 58L58 70M76 58L74 70M90 66L88 76')],
  ['contours', 'Contour lines', 'elevation map relief', line('M50 6C78 4 96 26 92 54S66 96 40 92S2 62 10 36S28 8 50 6ZM50 22C70 20 80 36 76 54S58 80 42 76S20 58 26 42S36 24 50 22ZM50 38C60 37 64 44 62 53S54 64 46 62S36 54 39 47S43 39 50 38Z')],
  ['forest', 'Forest', 'trees woods', shape('M24 12L42 46H34L46 70H2L14 46H6Z') + shape('M74 12L92 46H84L96 70H54L64 46H56Z') + shape('M50 28L68 60H61L74 84H26L39 60H32Z') + line('M50 84V95M20 70V82M80 70V82')],
  ['broadleaf-tree', 'Broadleaf tree', 'forest woods', shape('M50 6C66 6 74 16 74 26C86 28 92 38 88 50C86 62 76 68 64 66C56 72 44 72 36 66C24 68 14 62 12 50C8 38 14 28 26 26C26 16 34 6 50 6Z') + line('M50 48V95M50 66L62 54M50 74L38 60M36 95H64')],
  ['river', 'River', 'water stream', shape('M34 4C10 26 66 38 40 60C28 72 30 84 36 96H72C64 84 66 76 74 64C94 36 36 28 56 4Z') + line('M44 30C52 36 58 40 56 48M52 70C50 76 50 82 52 88')],
  ['lake', 'Lake', 'water pond', shape('M12 50C10 30 34 34 46 24S86 26 90 48S72 82 50 78S14 72 12 50Z') + line('M30 48C34 44 38 44 42 48S50 52 54 48M50 62C54 58 58 58 62 62S70 66 74 62')],
  ['swamp', 'Swamp', 'marsh wetland', line('M6 70H40M60 70H94M22 86H78M23 70V44M23 70L10 50M23 70L36 50M77 70V44M77 70L64 50M77 70L90 50M50 86V60M50 86L38 66M50 86L62 66')],
  ['desert', 'Desert', 'sand dunes', shape('M2 70C24 40 40 44 58 70S86 60 98 56V88H2Z') + circle(74, 24, 11) + line('M58 70C50 74 42 80 40 88')],
  ['coast', 'Coastline', 'beach sea shore', shape('M4 6H60C40 22 64 34 50 50S26 72 34 95H4Z') + line('M70 24C74 20 78 20 82 24S90 28 94 24M64 50C68 46 72 46 76 50S84 54 88 50M54 78C58 74 62 74 66 78S74 82 78 78')],
  ['cliff', 'Cliff', 'steep drop', shape('M4 24H56L50 40L58 56L48 72L54 90H4Z') + line('M54 90H96M14 34L24 40M30 48L40 50M16 62L28 66M32 76L42 80')],
  ['line-of-sight', 'Line of sight', 'los view path', shape('M2 90C26 86 34 58 50 58S74 86 98 90Z') + thin('M16 26L84 26') + line('M12 86V26M88 86V26') + dot(12, 26, 4) + dot(88, 26, 4)]
]

const group = (category: Category, prefix: string, drawings: readonly Drawing[]): SymbolItem[] =>
  drawings.map(([key, name, keywords, art]) => ({ id: `${prefix}/${key}`, name, category, keywords, size: 100, art }))

export const drawnItems: SymbolItem[] = [
  ...group('Radio and radar', 'radio', radio),
  ...group('Vehicles and aircraft', 'vehicle', vehicles),
  ...group('People', 'person', people),
  ...group('Terrain', 'terrain', terrain)
]
