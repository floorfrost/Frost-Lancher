import { describe, expect, test } from 'vitest'
import { MinecraftFolder, type Version } from '@xmcl/core'
import {
  DEFAULT_META_URL_ORNITHE,
  getFabricProfileUrls,
  resolveFabricProfileInstallManifest,
} from './fabric'

describe('getFabricProfileUrls', () => {
  test('uses Ornithe gen2 metadata endpoint for Minecraft 1.8.9', () => {
    expect(getFabricProfileUrls('1.8.9', '0.20.1', 'client', ['https://mirror.example'])).toEqual([
      `${DEFAULT_META_URL_ORNITHE}/v3/versions/gen2/fabric-loader/1.8.9/0.20.1/profile/json`,
    ])
    expect(getFabricProfileUrls('1.8.9', '0.20.1', 'server')).toEqual([
      `${DEFAULT_META_URL_ORNITHE}/v3/versions/gen2/fabric-loader/1.8.9/0.20.1/server/json`,
    ])
  })

  test('uses Fabric Meta with optional mirrors for modern Minecraft versions', () => {
    expect(getFabricProfileUrls('26.3', '0.20.1', 'client', ['https://mirror.example'])).toEqual([
      'https://mirror.example/fabric-meta/v2/versions/loader/26.3/0.20.1/profile/json',
      'https://meta.fabricmc.net/v2/versions/loader/26.3/0.20.1/profile/json',
    ])
  })
})

describe('resolveFabricProfileInstallManifest', () => {
  test('normalizes Ornithe 1.8.9-vanilla inheritsFrom to 1.8.9', () => {
    const ornitheProfile = {
      id: 'fabric-loader-0.20.1-1.8.9-ornithe-gen2',
      inheritsFrom: '1.8.9-vanilla',
      releaseTime: '2026-12-23T16:14:53+0100',
      time: '2026-12-23T16:14:53+0100',
      type: 'release',
      mainClass: 'net.fabricmc.loader.impl.launch.knot.KnotClient',
      libraries: [],
    } as unknown as Version

    const result = resolveFabricProfileInstallManifest(ornitheProfile, {
      minecraftVersion: '1.8.9',
      version: '0.20.1',
      minecraft: new MinecraftFolder('/minecraft'),
    })

    expect(result.version).toBe('1.8.9-fabric0.20.1')
    const writeOp = result.plan.tasks[0].operations[0]
    expect(writeOp.type).toBe('write')
    const written = JSON.parse((writeOp as { content: string }).content) as Version
    expect(written.id).toBe('1.8.9-fabric0.20.1')
    expect(written.inheritsFrom).toBe('1.8.9')
  })
})
