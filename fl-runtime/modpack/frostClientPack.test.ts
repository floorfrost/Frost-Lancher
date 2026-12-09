import { describe, expect, it } from 'vitest'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { FROST_CLIENT_PACK_VERSIONS, resolveFrostClientPackFile } from './frostClientPack'

describe('frostClientPack', () => {
  it('resolves bundled .mrpack files for all 26.1 through 26.3 versions', () => {
    const packDir = fileURLToPath(new URL('../../assets/frost-client-pack', import.meta.url))
    for (const ver of FROST_CLIENT_PACK_VERSIONS) {
      const resolved = resolveFrostClientPackFile(packDir, ver)
      expect(resolved).toBe(join(packDir, `frost-client-${ver}-fabric.mrpack`))
    }
    expect(resolveFrostClientPackFile(packDir, '1.20.1')).toBeUndefined()
    expect(resolveFrostClientPackFile(packDir, '../bad')).toBeUndefined()
  })
})
