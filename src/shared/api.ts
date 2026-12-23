/** The only surface the renderer can use to reach the desktop side of the app. */
export interface DuranvaApi {
  getVersion(): Promise<string>
}

export const channels = {
  getVersion: 'app:get-version'
} as const
