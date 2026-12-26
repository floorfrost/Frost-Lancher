import { describe, expect, test } from 'vitest'
import {
  buildTunedG1GcArgs,
  hasExplicitGcFlag,
  hasExplicitHeapFlag,
  parseExplicitXmxMb,
  resolveClientLaunchJvmConfig,
  resolveDefaultHeapBounds,
  selectG1HeapRegionSizeMb,
} from './jvmTuning'

const GB = 1024 * 1024 * 1024

describe('jvmTuning', () => {
  test('detects explicit -Xms and -Xmx flags', () => {
    expect(hasExplicitHeapFlag(['-Xmx6G'])).toBe(true)
    expect(hasExplicitHeapFlag([' -Xms2048M '])).toBe(true)
    expect(hasExplicitHeapFlag(['-XX:+UseZGC'])).toBe(false)
    expect(hasExplicitHeapFlag(undefined)).toBe(false)
  })

  test('assigns proportional default heap bounds on 16GB hosts when unassigned', () => {
    expect(resolveDefaultHeapBounds({ totalMemoryBytes: 16 * GB })).toEqual({
      minMemory: 3072,
      maxMemory: 5120,
    })
    expect(resolveDefaultHeapBounds({ totalMemoryBytes: 8 * GB })).toEqual({
      minMemory: 2048,
      maxMemory: 3072,
    })
    expect(resolveDefaultHeapBounds({ totalMemoryBytes: 4 * GB })).toEqual({
      minMemory: 1024,
      maxMemory: 2048,
    })
  })

  test('preserves explicit minMemory/maxMemory or custom heap VM flags', () => {
    expect(
      resolveDefaultHeapBounds({
        minMemory: 4096,
        maxMemory: 6144,
        totalMemoryBytes: 16 * GB,
      }),
    ).toEqual({
      minMemory: 4096,
      maxMemory: 6144,
    })

    expect(
      resolveDefaultHeapBounds({
        vmOptions: ['-Xmx6G'],
        totalMemoryBytes: 16 * GB,
      }),
    ).toEqual({
      minMemory: undefined,
      maxMemory: undefined,
    })
  })

  test('scales G1HeapRegionSize to avoid young-gen starvation on 2-6GB heaps', () => {
    expect(selectG1HeapRegionSizeMb(2048)).toBe(8)
    expect(selectG1HeapRegionSizeMb(6144)).toBe(8)
    expect(selectG1HeapRegionSizeMb(8192)).toBe(16)
    expect(selectG1HeapRegionSizeMb(16384)).toBe(32)

    const args6G = buildTunedG1GcArgs(6144)
    expect(args6G).toContain('-XX:G1HeapRegionSize=8M')
    expect(args6G).toContain('-XX:+PerfDisableSharedMem')
    expect(args6G).not.toContain('-Xmx2G')
  })

  test('respects custom vmOptions verbatim while still preventing unassigned heap starvation if no -Xmx/-Xms', () => {
    const customGc = resolveClientLaunchJvmConfig({
      vmOptions: ['-XX:+UseZGC', '-Xmx8G'],
      totalMemoryBytes: 16 * GB,
    })
    expect(customGc.extraJVMArgs).toEqual(['-XX:+UseZGC', '-Xmx8G'])
    expect(customGc.minMemory).toBeUndefined()
    expect(customGc.maxMemory).toBeUndefined()

    const defaultLaunch = resolveClientLaunchJvmConfig({
      totalMemoryBytes: 16 * GB,
    })
    expect(defaultLaunch.minMemory).toBe(3072)
    expect(defaultLaunch.maxMemory).toBe(5120)
    expect(defaultLaunch.extraJVMArgs).toContain('-XX:G1HeapRegionSize=8M')
    expect(defaultLaunch.extraJVMArgs).toContain('-XX:+ExplicitGCInvokesConcurrent')
    expect(defaultLaunch.extraJVMArgs).toContain('-XX:+UseStringDeduplication')

    expect(hasExplicitGcFlag(['-Dfile.encoding=UTF-8'])).toBe(false)
    expect(hasExplicitGcFlag(['-XX:+UseZGC'])).toBe(true)
    expect(parseExplicitXmxMb(['-Xmx8G'])).toBe(8192)

    const nonGcCustom = resolveClientLaunchJvmConfig({
      vmOptions: ['-Dfile.encoding=UTF-8', '-Xmx8G'],
      totalMemoryBytes: 16 * GB,
    })
    expect(nonGcCustom.extraJVMArgs).toContain('-XX:+UseG1GC')
    expect(nonGcCustom.extraJVMArgs).toContain('-XX:G1HeapRegionSize=16M')
    expect(nonGcCustom.extraJVMArgs).toContain('-Dfile.encoding=UTF-8')
    expect(nonGcCustom.extraJVMArgs).toContain('-Xmx8G')
  })
})
