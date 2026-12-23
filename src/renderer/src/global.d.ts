import type { DuranvaApi } from '../../shared/api'

declare global {
  interface Window {
    duranva: DuranvaApi
  }
}
