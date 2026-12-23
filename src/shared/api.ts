/** The only surface the renderer can use to reach the desktop side of the app. */
export interface DuranvaApi {
  getVersion(): Promise<string>
  /** Raises a normal paste event, as if the user had pressed Ctrl+V. */
  paste(): Promise<void>
}

export const channels = {
  getVersion: 'app:get-version',
  paste: 'edit:paste'
} as const
