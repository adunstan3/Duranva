import type { Scene, SceneElement } from './model'
import { parseSettings, type Settings } from './settings'
import { parseElements, sceneFromElements } from './validate'

/** A named copy of the drawing, kept inside its file. */
export interface Version {
  readonly id: string
  readonly name: string
  /** When it was saved, in milliseconds since 1970. */
  readonly time: number
  readonly elements: readonly SceneElement[]
  /** These never hold versions of their own. */
  readonly settings: Settings
}

const maximumVersions = 500

const scenes = new WeakMap<Version, Scene>()

/** The drawing as it was. */
export function sceneOf(version: Version): Scene {
  let scene = scenes.get(version)
  if (!scene) {
    scene = sceneFromElements(version.elements, version.settings)
    scenes.set(version, scene)
  }
  return scene
}

/** Rebuilds versions from a file, leaving out any that make no sense. */
export function parseVersions(input: unknown): Version[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  return input.slice(0, maximumVersions).flatMap((raw: unknown): Version[] => {
    const { id, name, time, elements, settings } = (raw ?? {}) as Record<string, unknown>
    if (typeof id !== 'string' || seen.has(id) || typeof name !== 'string' || !Number.isFinite(time)) return []
    seen.add(id)
    return [{ id, name, time: time as number, elements: parseElements(elements, settings), settings: parseSettings(settings) }]
  })
}
