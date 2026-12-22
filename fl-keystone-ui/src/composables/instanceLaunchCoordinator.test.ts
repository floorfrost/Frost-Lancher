vi.mock('./commandHost', () => ({ useRendererCommandHost: vi.fn() }))
import type { HorizonService, LaunchService } from '@xmcl/runtime-api'
import { effectScope } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type { RendererCommandHost } from './commandHost'
import { useInstanceLaunchCoordinator } from './instanceLaunchCoordinator'

function createHarness(
  initialProcesses: Promise<any[]> = Promise.resolve([]),
  initialHorizonProcesses?: Promise<any[]>,
) {
  const listeners = new Map<string, Set<(event: any) => void>>()
  const horizonListeners = new Map<string, Set<(event: any) => void>>()
  const launchService = {
    getGameProcesses: vi.fn().mockReturnValue(initialProcesses),
    on: vi.fn((event: string, listener: (event: any) => void) => {
      const eventListeners = listeners.get(event) ?? new Set()
      eventListeners.add(listener)
      listeners.set(event, eventListeners)
    }),
    removeListener: vi.fn((event: string, listener: (event: any) => void) => {
      listeners.get(event)?.delete(listener)
    }),
  } as unknown as LaunchService
  const horizonService = initialHorizonProcesses
    ? ({
        getRunningProcesses: vi.fn().mockReturnValue(initialHorizonProcesses),
        on: vi.fn((event: string, listener: (event: any) => void) => {
          const eventListeners = horizonListeners.get(event) ?? new Set()
          eventListeners.add(listener)
          horizonListeners.set(event, eventListeners)
        }),
        removeListener: vi.fn((event: string, listener: (event: any) => void) => {
          horizonListeners.get(event)?.delete(listener)
        }),
      } as unknown as HorizonService)
    : undefined
  const commandHost = {
    dispatch: vi.fn(),
  } as unknown as RendererCommandHost
  const scope = effectScope()
  const coordinator = scope.run(() => useInstanceLaunchCoordinator(commandHost, launchService, horizonService))!
  const emit = (event: string, payload: any) => {
    for (const listener of listeners.get(event) ?? []) listener(payload)
  }
  const emitHorizon = (event: string, payload: any) => {
    for (const listener of horizonListeners.get(event) ?? []) listener(payload)
  }

  return { coordinator, emit, emitHorizon, horizonService, scope }
}

describe('instance launch coordinator', () => {
  it('deduplicates launch operations by instance path', async () => {
    const { coordinator, scope } = createHarness()
    let finish!: () => void
    const runner = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))

    const first = coordinator.launch('instance-a', runner)
    const second = coordinator.launch('instance-a', runner)

    expect(second).toBe(first)
    expect(runner).toHaveBeenCalledOnce()
    expect(coordinator.isLaunching('instance-a')).toBe(true)

    finish()
    await first

    expect(coordinator.isLaunching('instance-a')).toBe(false)
    scope.stop()
  })

  it('tracks running processes by instance path', () => {
    const { coordinator, emit, scope } = createHarness()

    emit('minecraft-start', { pid: 1, gameDirectory: 'instance-a' })
    emit('minecraft-start', { pid: 2, gameDirectory: 'instance-a' })
    expect(coordinator.isRunning('instance-a')).toBe(true)

    emit('minecraft-exit', { pid: 1 })
    expect(coordinator.isRunning('instance-a')).toBe(true)

    emit('minecraft-exit', { pid: 2 })
    expect(coordinator.isRunning('instance-a')).toBe(false)
    scope.stop()
  })

  it('marks the instance running as soon as the launch command returns a pid', async () => {
    const { coordinator, scope } = createHarness()

    await coordinator.launch('instance-a', async () => 42)

    expect(coordinator.isLaunching('instance-a')).toBe(false)
    expect(coordinator.isRunning('instance-a')).toBe(true)
    scope.stop()
  })

  it('does not restore a process that exits before the initial snapshot resolves', async () => {
    let resolveProcesses!: (processes: any[]) => void
    const initialProcesses = new Promise<any[]>((resolve) => { resolveProcesses = resolve })
    const { coordinator, emit, scope } = createHarness(initialProcesses)

    emit('minecraft-exit', { pid: 42 })
    resolveProcesses([{ pid: 42, options: { gameDirectory: 'instance-a' } }])
    await initialProcesses
    await Promise.resolve()

    expect(coordinator.isRunning('instance-a')).toBe(false)
    scope.stop()
  })

  it('tracks Horizon instances across horizon-start, horizon-exit, and initial snapshot', async () => {
    let resolveHorizon!: (processes: any[]) => void
    const initialHorizon = new Promise<any[]>((resolve) => { resolveHorizon = resolve })
    const { coordinator, emitHorizon, horizonService, scope } = createHarness(Promise.resolve([]), initialHorizon)

    emitHorizon('horizon-start', { instancePath: 'instance-horizon', pid: 700 })
    expect(coordinator.isRunning('instance-horizon')).toBe(true)

    // Simulate a process that exited before initial Horizon snapshot settled
    emitHorizon('horizon-exit', { instancePath: 'instance-old', pid: 699 })
    resolveHorizon([{ instancePath: 'instance-old', pid: 699 }])
    await initialHorizon
    await Promise.resolve()
    expect(coordinator.isRunning('instance-old')).toBe(false)

    emitHorizon('horizon-exit', { instancePath: 'instance-horizon', pid: 700 })
    expect(coordinator.isRunning('instance-horizon')).toBe(false)

    scope.stop()
    expect(horizonService!.removeListener).toHaveBeenCalledWith('horizon-start', expect.any(Function))
    expect(horizonService!.removeListener).toHaveBeenCalledWith('horizon-exit', expect.any(Function))
  })
})