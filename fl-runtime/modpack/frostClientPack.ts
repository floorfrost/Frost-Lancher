import { existsSync } from 'fs'
import { join } from 'path'
import type { InjectionKey } from '~/app'

export const kFrostClientPackDirectory: InjectionKey<string> = Symbol('FrostClientPackDirectory')

export const FROST_CLIENT_PACK_VERSIONS = ['26.1', '26.1.1', '26.1.2', '26.2', '26.3'] as const

export function resolveFrostClientPackFile(packDir: string | undefined, minecraftVersion: string): string | undefined {
  const clean = minecraftVersion.trim()
  if (!clean || !/^[0-9.]+$/.test(clean)) return undefined
  const filename = `frost-client-${clean}-fabric.mrpack`
  const candidates = [
    packDir ? join(packDir, filename) : '',
    join(process.cwd(), 'assets', 'frost-client-pack', filename),
  ].filter(Boolean)
  return candidates.find((p) => existsSync(p))
}
