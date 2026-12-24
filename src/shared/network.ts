/** The port of a demo that others can join, so that Windows only has to be asked about one. */
export const demoPort = 4780

/** An address within an office or home, which the internet can't reach, or this computer itself. */
export function isNearby(address: string): boolean {
  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false
  const [first, second] = parts as [number, number]
  return first === 127 || first === 10 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31)
}

/** Makes an address out of what someone typed, such as 192.168.1.5. Null if a demo can't be there. */
export function demoAddress(text: string): string | null {
  const typed = text.trim()
  const full = /^\w+:\/\//.test(typed) ? typed : `http://${typed}`
  if (!URL.canParse(full)) return null
  const { protocol, hostname, port } = new URL(full)
  return protocol === 'http:' && isNearby(hostname) ? `http://${hostname}:${port || demoPort}` : null
}
