import type { DuranvaApi } from '../../src/shared/api'

declare global {
  interface Window {
    duranva: DuranvaApi
  }
}
