import os from 'os'

export interface ClientJvmTuningInput {
  minMemory?: number
  maxMemory?: number
  vmOptions?: readonly string[]
  totalMemoryBytes?: number
}

export interface ResolvedClientJvmConfig {
  minMemory?: number
  maxMemory?: number
  extraJVMArgs: string[]
}

const MB = 1024 * 1024

/**
 * Checks whether custom VM arguments already specify a heap boundary (`-Xms` or `-Xmx`).
 */
export function hasExplicitHeapFlag(vmOptions?: readonly string[]): boolean {
  if (!vmOptions) return false
  return vmOptions.some((flag) => {
    const trimmed = flag.trim()
    return trimmed.startsWith('-Xmx') || trimmed.startsWith('-Xms')
  })
}

/**
 * Checks whether custom VM arguments already select or configure a garbage collector.
 */
export function hasExplicitGcFlag(vmOptions?: readonly string[]): boolean {
  if (!vmOptions) return false
  return vmOptions.some((flag) => {
    const trimmed = flag.trim()
    return /^-XX:[+-]Use(?:G1|Z|Shenandoah|Parallel|ParallelOld|Serial|ConcMarkSweep|Epsilon)GC$/i.test(trimmed) ||
      /^-XX:(?:G1|MaxGCPauseMillis=|ZAllocationSpikeTolerance=|Shenandoah)/i.test(trimmed)
  })
}

/**
 * Parses an explicit `-Xmx` flag in megabytes so G1 region sizing still scales appropriately.
 */
export function parseExplicitXmxMb(vmOptions?: readonly string[]): number | undefined {
  if (!vmOptions) return undefined
  for (let i = vmOptions.length - 1; i >= 0; i--) {
    const match = /^-Xmx(\d+)([kmg])?$/i.exec(vmOptions[i].trim())
    if (!match) continue
    const amount = Number.parseInt(match[1], 10)
    if (!Number.isFinite(amount) || amount <= 0) continue
    const unit = (match[2] || '').toLowerCase()
    if (unit === 'g') return amount * 1024
    if (unit === 'm') return amount
    if (unit === 'k') return Math.max(1, Math.floor(amount / 1024))
    return Math.max(1, Math.floor(amount / MB))
  }
  return undefined
}

/**
 * Selects an appropriate G1GC region size (in MB) for the effective max heap size.
 * Larger 32M regions on small/medium heaps shrink region counts and can starve young gen.
 */
export function selectG1HeapRegionSizeMb(maxMemoryMb: number): 8 | 16 | 32 {
  if (maxMemoryMb <= 6144) return 8
  if (maxMemoryMb <= 12288) return 16
  return 32
}

/**
 * Resolves balanced initial/max heap bounds (in MB) from system memory when no explicit
 * memory allocation was configured, avoiding JVM default tiny initial heaps (e.g. 256 MB).
 */
export function resolveDefaultHeapBounds(input: ClientJvmTuningInput): {
  minMemory?: number
  maxMemory?: number
} {
  const hasMin = typeof input.minMemory === 'number' && Number.isFinite(input.minMemory) && input.minMemory > 0
  const hasMax = typeof input.maxMemory === 'number' && Number.isFinite(input.maxMemory) && input.maxMemory > 0
  if (hasMin || hasMax || hasExplicitHeapFlag(input.vmOptions)) {
    return {
      minMemory: hasMin ? input.minMemory : undefined,
      maxMemory: hasMax ? input.maxMemory : undefined,
    }
  }

  const totalBytes = input.totalMemoryBytes ?? os.totalmem()
  const totalMb = Math.floor(totalBytes / MB)

  if (totalMb < 6144) {
    return { minMemory: 1024, maxMemory: 2048 }
  }
  if (totalMb < 10240) {
    return { minMemory: 2048, maxMemory: 3072 }
  }
  if (totalMb < 14336) {
    return { minMemory: 2048, maxMemory: 4096 }
  }
  return { minMemory: 3072, maxMemory: 5120 }
}

/**
 * Builds low-pause G1GC arguments tuned for Minecraft client frame-time stability.
 */
export function buildTunedG1GcArgs(effectiveMaxMemoryMb: number): string[] {
  const regionSizeMb = selectG1HeapRegionSizeMb(effectiveMaxMemoryMb)
  return [
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    '-XX:+ExplicitGCInvokesConcurrent',
    '-XX:+UseStringDeduplication',
    '-XX:MaxGCPauseMillis=35',
    '-XX:G1NewSizePercent=30',
    '-XX:G1MaxNewSizePercent=40',
    `-XX:G1HeapRegionSize=${regionSizeMb}M`,
    '-XX:G1ReservePercent=20',
    '-XX:InitiatingHeapOccupancyPercent=15',
    '-XX:G1MixedGCLiveThresholdPercent=90',
    '-XX:SurvivorRatio=32',
    '-XX:+PerfDisableSharedMem',
  ]
}

/**
 * Resolves heap memory bounds and GC flags for client launches without overriding
 * explicit user VM options or explicit GC selections.
 */
export function resolveClientLaunchJvmConfig(input: ClientJvmTuningInput): ResolvedClientJvmConfig {
  const custom = (input.vmOptions ?? []).map((v) => v.trim()).filter(Boolean)
  const { minMemory, maxMemory } = resolveDefaultHeapBounds({
    ...input,
    vmOptions: custom,
  })

  if (custom.length > 0 && hasExplicitGcFlag(custom)) {
    return {
      minMemory,
      maxMemory,
      extraJVMArgs: custom,
    }
  }

  const totalMb = Math.floor((input.totalMemoryBytes ?? os.totalmem()) / MB)
  const explicitXmxMb = parseExplicitXmxMb(custom)
  const effectiveMaxMb = explicitXmxMb ?? maxMemory ?? minMemory ?? Math.min(8192, Math.max(2048, Math.floor(totalMb / 4)))
  const tunedArgs = buildTunedG1GcArgs(effectiveMaxMb)

  return {
    minMemory,
    maxMemory,
    extraJVMArgs: custom.length > 0 ? [...tunedArgs, ...custom] : tunedArgs,
  }
}
