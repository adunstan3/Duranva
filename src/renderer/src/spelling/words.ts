import { textsOf } from '../editor/find'
import type { ElementId, SceneElement } from '../scene/model'

/** Common in the drawings Duranva is made for, but not in an ordinary dictionary. */
const knownWords =
  'Durandal Duranva SATCOM MILCOM UAV UAVs UAS UGV USV RF EW EMI EMC ISR SIGINT ELINT COMINT HUMINT GPS GNSS HF VHF UHF SHF EHF LOS BLOS NLOS LTE MIMO OFDM TDMA FDMA CDMA SDR SNR dB dBm dBi Hz kHz MHz GHz kbps Mbps Gbps IP TCP UDP LAN WAN VLAN VPN QoS MANET waveform waveforms transceiver transceivers datalink datalinks uplink uplinks downlink downlinks geolocation jammer jammers beamforming'.split(' ')

const word = /\p{L}[\p{L}\p{M}]*(?:['’]\p{L}[\p{L}\p{M}]*)*/gu
/** Addresses, file names, part numbers and grid references aren't words, and neither are single letters. */
const notWords = /\S*(?:[@\\/_]|:\/\/|\p{L}\.\p{L})\S*|[\p{L}\p{M}\p{N}-]*\p{N}[\p{L}\p{M}\p{N}-]*/gu

export function wordsIn(text: string): string[] {
  // A slash also joins two words, as in "and/or", so only longer paths are left out.
  const spaced = text.replace(/(?<![\S])(\p{L}+)\/(\p{L}+)(?![^\s.,;:!?)])/gu, '$1 $2')
  return (spaced.replace(notWords, ' ').match(word) ?? []).filter((found) => found.length > 1)
}

/** Every different word in a drawing, with the objects it's in. */
export function collectWords(elements: readonly SceneElement[]): Map<string, ElementId[]> {
  const words = new Map<string, ElementId[]>()
  for (const element of elements) {
    for (const found of new Set(textsOf(element).flatMap(wordsIn))) {
      words.set(found, [...(words.get(found) ?? []), element.id])
    }
  }
  return words
}

/**
 * Whether the user's own words include this one. A word with capitals, such as an acronym, has to be
 * written the same way. Other words can also be capitalised.
 */
export function isOwnWord(found: string, own: ReadonlySet<string>): boolean {
  const base = found.replace(/['’]s$/i, '')
  return [found, base].some((w) => own.has(w) || own.has(w.toLowerCase()))
}

export const ownWords = (words: readonly string[]): ReadonlySet<string> => new Set([...knownWords, ...words])

/** Reads a list typed or pasted by the user, with the words separated by spaces, commas or lines. */
export const parseWords = (text: string): string[] => [...new Set(text.split(/[\s,;]+/).filter(Boolean))].slice(0, 20_000)
