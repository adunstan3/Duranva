import ms from 'milsymbol'

/** NATO symbols, drawn by milsymbol (MIT licence) from a 15-character code (MIL-STD-2525C). */
export const affiliations = { F: 'Friendly', H: 'Hostile', N: 'Neutral', U: 'Unknown' } as const
export type Affiliation = keyof typeof affiliations

export const echelons = {
  '--': 'No size',
  '-A': 'Team',
  '-B': 'Squad',
  '-C': 'Section',
  '-D': 'Platoon',
  '-E': 'Company',
  '-F': 'Battalion',
  '-G': 'Regiment',
  '-H': 'Brigade',
  '-I': 'Division',
  '-J': 'Corps'
} as const
export type Echelon = keyof typeof echelons

/** The code's domain letter and six-letter function. Only units have a size. */
type Entry = readonly [name: string, domain: 'G' | 'A' | 'S' | 'U' | 'P' | 'F', code: string]

export const militaryGroups: Record<string, readonly Entry[]> = {
  Units: [
    ['Infantry', 'G', 'UCI---'],
    ['Mechanised infantry', 'G', 'UCIZ--'],
    ['Motorised infantry', 'G', 'UCIM--'],
    ['Airborne infantry', 'G', 'UCIA--'],
    ['Armour', 'G', 'UCA---'],
    ['Reconnaissance', 'G', 'UCR---'],
    ['Field artillery', 'G', 'UCF---'],
    ['Air defence', 'G', 'UCD---'],
    ['Missile', 'G', 'UCM---'],
    ['Engineers', 'G', 'UCE---'],
    ['Rotary-wing aviation', 'G', 'UCVR--'],
    ['Fixed-wing aviation', 'G', 'UCVF--'],
    ['Drone unit', 'G', 'UCVU--'],
    ['Signals', 'G', 'UUS---'],
    ['Military intelligence', 'G', 'UUM---'],
    ['Signals intelligence', 'G', 'UUMS--'],
    ['Electronic warfare', 'G', 'UUMSE-'],
    ['Direction finding', 'G', 'UUMSED'],
    ['Jamming', 'G', 'UUMSEJ'],
    ['Intercept', 'G', 'UUMSEC'],
    ['Military police', 'G', 'UULM--'],
    ['Medical', 'G', 'USM---'],
    ['Supply', 'G', 'USS---'],
    ['Maintenance', 'G', 'USX---'],
    ['Transport', 'G', 'UST---'],
    ['Special forces', 'F', 'GS----']
  ],
  Equipment: [
    ['Tank', 'G', 'EVAT--'],
    ['Armoured carrier', 'G', 'EVAA--'],
    ['Utility vehicle', 'G', 'EVU---'],
    ['Howitzer', 'G', 'EWH---'],
    ['Mortar', 'G', 'EWO---'],
    ['Missile launcher', 'G', 'EWM---'],
    ['Air defence missile', 'G', 'EWMA--'],
    ['Air defence gun', 'G', 'EWA---'],
    ['Rifle', 'G', 'EWRR--'],
    ['Radar', 'G', 'ESR---'],
    ['Sensor', 'G', 'ES----']
  ],
  'Air and space': [
    ['Aircraft', 'A', 'M-----'],
    ['Fighter', 'A', 'MFF---'],
    ['Bomber', 'A', 'MFB---'],
    ['Attack aircraft', 'A', 'MFA---'],
    ['Transport aircraft', 'A', 'MFC---'],
    ['Tanker', 'A', 'MFK---'],
    ['Reconnaissance aircraft', 'A', 'MFR---'],
    ['Airborne early warning', 'A', 'MFRW--'],
    ['Electronic warfare aircraft', 'A', 'MFJ---'],
    ['Drone', 'A', 'MFQ---'],
    ['Helicopter', 'A', 'MH----'],
    ['Attack helicopter', 'A', 'MHA---'],
    ['Missile in flight', 'A', 'W-----'],
    ['Satellite', 'P', 'S-----']
  ],
  Sea: [
    ['Warship', 'S', 'C-----'],
    ['Aircraft carrier', 'S', 'CLCV--'],
    ['Cruiser', 'S', 'CLCC--'],
    ['Destroyer', 'S', 'CLDD--'],
    ['Frigate', 'S', 'CLFF--'],
    ['Patrol boat', 'S', 'CP----'],
    ['Submarine', 'U', 'S-----'],
    ['Mine', 'U', 'WM----']
  ],
  Installations: [
    ['Military base', 'G', 'IB----'],
    ['Airfield', 'G', 'IBA---'],
    ['Naval base', 'G', 'IBN---'],
    ['Telecommunications', 'G', 'IUT---'],
    ['Power station', 'G', 'IUE---'],
    ['Hospital', 'G', 'IXH---']
  ]
}

const prefix = 'military/'

export function militaryId([, domain, code]: Entry, affiliation: Affiliation, echelon: Echelon): string {
  const isUnit = (domain === 'G' && code.startsWith('U')) || domain === 'F'
  const modifier = code.startsWith('I') ? 'H-' : isUnit ? echelon : '--'
  return `${prefix}S${affiliation}${domain}P${code}${modifier}---`
}

export const isMilitary = (id: string) => /^military\/[A-Z0-9*-]{15}$/.test(id)

export interface Art {
  readonly viewBox: readonly [x: number, y: number, width: number, height: number]
  readonly body: string
}

export function militaryArt(id: string): Art | null {
  if (!isMilitary(id)) return null
  const symbol = new ms.Symbol(id.slice(prefix.length), { size: 60 })
  const svg = symbol.asSVG()
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1]?.split(/\s+/).map(Number)
  if (!symbol.isValid() || viewBox?.length !== 4) return null
  return {
    viewBox: viewBox as unknown as Art['viewBox'],
    body: svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  }
}

export function militaryName(id: string): string {
  const [domain, code] = [id.charAt(prefix.length + 2), id.slice(prefix.length + 4, prefix.length + 10)]
  return Object.values(militaryGroups).flat().find((entry) => entry[1] === domain && entry[2] === code)?.[0] ?? 'Unit'
}
