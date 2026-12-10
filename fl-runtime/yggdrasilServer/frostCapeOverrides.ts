const capeOverrides = new Map<string, string>()
let defaultElytraJarPath: string | undefined

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replaceAll('-', '')
}

export function setFrostCapeOverride(profileId: string | undefined, profileName: string | undefined, capeUrl: string | undefined): void {
  const keys = [profileId, profileName].filter((k): k is string => Boolean(k && k.trim())).map(normalizeKey)
  for (const key of keys) {
    if (capeUrl) {
      capeOverrides.set(key, capeUrl)
    } else {
      capeOverrides.delete(key)
    }
  }
}

export function getFrostCapeOverride(idOrName: string): string | undefined {
  if (!idOrName) return undefined
  return capeOverrides.get(normalizeKey(idOrName))
}

export function setFrostDefaultElytraJar(jarPath: string | undefined): void {
  defaultElytraJarPath = jarPath?.trim() || undefined
}

export function getFrostDefaultElytraJar(): string | undefined {
  return defaultElytraJarPath
}
