import { describe, expect, it } from 'vitest'
import {
  buildModrinthSearchParams,
  extractRequiredModrinthDeps,
  pickModrinthJarFile,
} from './togetherServer'

describe('togetherServer helpers', () => {
  it('builds Modrinth search params for Paper plugins', () => {
    const params = buildModrinthSearchParams('essentials', 'plugins', 'paper', '1.21.4')
    expect(params.get('query')).toBe('essentials')
    expect(JSON.parse(params.get('facets')!)).toEqual([
      ['project_type:plugin'],
      ['categories:paper', 'categories:spigot', 'categories:bukkit'],
      ['versions:1.21.4'],
    ])
  })

  it('builds Modrinth search params for Fabric mods', () => {
    const params = buildModrinthSearchParams('lithium', 'mods', 'fabric', '1.21.4')
    expect(params.get('query')).toBe('lithium')
    expect(JSON.parse(params.get('facets')!)).toEqual([
      ['project_type:mod'],
      ['categories:fabric'],
      ['versions:1.21.4'],
    ])
  })

  it('picks primary .jar files and extracts required Modrinth dependencies', () => {
    const file = pickModrinthJarFile({
      files: [
        { url: 'https://example.com/readme.txt', filename: 'readme.txt', primary: true },
        { url: 'https://example.com/plugin.jar', filename: 'plugin.jar', primary: false },
      ],
    })
    expect(file?.filename).toBe('plugin.jar')

    const deps = extractRequiredModrinthDeps({
      files: [],
      dependencies: [
        { project_id: 'P1OZGk5p', dependency_type: 'required' },
        { project_id: 'YlKdE5VK', dependency_type: 'optional' },
      ],
    })
    expect(deps).toEqual([{ project_id: 'P1OZGk5p', dependency_type: 'required' }])
  })
})
