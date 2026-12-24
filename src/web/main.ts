import { createWebApi } from './api'
import { fillGaps } from './insecure'

fillGaps()

// The interface looks for this as soon as it loads.
Object.defineProperty(window, 'duranva', { value: createWebApi() })
document.documentElement.classList.add('website')
void import('../renderer/src/main')
