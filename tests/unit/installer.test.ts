import { expect, it } from 'vitest'
import { compareVersions, installerVersion } from '../../src/shared/installer'

it('recognises Duranva installers by name', () => {
  expect(installerVersion('Duranva-Setup-1.20.3.exe')).toBe('1.20.3')
  expect(installerVersion('Duranva-Setup-1.20.3 (2).exe')).toBe('1.20.3')
  for (const name of ['Other-Setup-1.0.0.exe', 'Duranva-Setup-1.0.0.exe.txt', 'Duranva-Setup.exe']) {
    expect(installerVersion(name)).toBeNull()
  }
})

it('compares versions as numbers', () => {
  expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0)
  expect(compareVersions('1.0.0', '1.0.1')).toBeLessThan(0)
  expect(compareVersions('1.2.3', '1.2.3')).toBe(0)
})
