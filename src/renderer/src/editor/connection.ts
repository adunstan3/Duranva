/** Long enough not to keep asking, short enough to notice a cable that was just plugged in. */
const freshFor = 10_000

let online = false
let checkedAt = -Infinity

/** Whether the internet could be reached the last time that was checked. */
export const isOnline = () => online

/** Checks again, unless that was only just done. */
export async function checkConnection(): Promise<void> {
  if (performance.now() - checkedAt < freshFor) return
  checkedAt = performance.now()
  online = await window.duranva.isOnline()
}

/** Keeps the answer up to date, so that it's known by the time a classification is chosen. */
export function watchConnection(): void {
  const checkNow = () => {
    checkedAt = -Infinity
    void checkConnection()
  }
  window.addEventListener('online', checkNow)
  window.addEventListener('offline', checkNow)
  window.addEventListener('focus', () => void checkConnection())
  checkNow()
}

/** For tests. */
export const setOnline = (value: boolean) => (online = value)
