import { effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { InstanceInstallServiceKey, InstanceModsServiceKey } from '@xmcl/runtime-api'

const mocks = vi.hoisted(() => ({
  installInstanceFiles: vi.fn().mockResolvedValue(undefined),
  uninstall: vi.fn().mockResolvedValue(undefined),
  revalidate: vi.fn(),
  updateMetadata: vi.fn().mockResolvedValue(undefined),
  notify: vi.fn(),
  fetchManifest: vi.fn(),
}))

const state = {
  instance: ref({ path: 'C:/instances/Frost-1.21.11', name: 'Frost 1.21.11' }),
  path: ref('C:/instances/Frost-1.21.11'),
  runtime: ref({ minecraft: '1.21.11' }),
  mods: ref([
    {
      modId: 'polyplus',
      fileName: 'polyplus-2.7.12+1.21.11.jar',
      path: 'C:/instances/Frost-1.21.11/mods/polyplus-2.7.12+1.21.11.jar',
      version: '2.7.12+1.21.11',
      hash: 'oldsha',
      size: 93661832,
      enabled: true,
    },
    {
      modId: 'oneconfigv1',
      fileName: 'OneConfig-1.21.11-fabric-1.12.1.jar',
      path: 'C:/instances/Frost-1.21.11/mods/OneConfig-1.21.11-fabric-1.12.1.jar',
      enabled: true,
    },
  ]),
  isValidating: ref(false),
  isStartupActive: ref(false),
  onboardingActive: ref(false),
  isBlockingAuthGate: ref(false),
}

vi.mock('@/util/inject', () => ({
  injection: (key: unknown) => {
    if (String(key).includes('instance-mods')) {
      return {
        mods: state.mods,
        isValidating: state.isValidating,
        revalidate: mocks.revalidate,
        updateMetadata: mocks.updateMetadata,
      }
    }
    return {
      instance: state.instance,
      path: state.path,
      runtime: state.runtime,
    }
  },
}))

vi.mock('./instance', () => ({ kInstance: Symbol('Instance') }))
vi.mock('./instanceMods', () => ({ kInstanceModsContext: Symbol('instance-mods') }))
vi.mock('@/util/error', () => ({ getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)) }))

vi.mock('./service', () => ({
  useService: (key: unknown) => {
    if (key === InstanceInstallServiceKey) return { installInstanceFiles: mocks.installInstanceFiles }
    if (key === InstanceModsServiceKey) return { uninstall: mocks.uninstall }
    return {}
  },
}))

vi.mock('./notifier', () => ({
  useNotifier: () => ({ notify: mocks.notify }),
}))

vi.mock('./oneClientOnboarding', () => ({
  useOneClientOnboarding: () => ({
    isStartupActive: state.isStartupActive,
    onboardingActive: state.onboardingActive,
    isBlockingAuthGate: state.isBlockingAuthGate,
  }),
}))

vi.mock('./frostClientBundle', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./frostClientBundle')>()
  return {
    ...actual,
    fetchFrostClientManifest: mocks.fetchManifest,
  }
})

vi.mock('@vueuse/core', () => ({
  useEventListener: vi.fn(),
}))

describe('frostClientUpdate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.fetchManifest.mockResolvedValue({
      version: '2.7.13',
      repository: 'floorfrost/Frost-Launcher-Client',
      tag: 'v2.7.13',
      bundles: {
        '1.21.11': {
          minecraft: '1.21.11',
          loader: 'fabric',
          fabricLoader: '0.20.1',
          mods: [
            {
              fileName: 'polyplus-2.7.13+1.21.11.jar',
              url: 'https://github.com/floorfrost/Frost-Launcher-Client/releases/download/v2.7.13/polyplus-2.7.13%2B1.21.11.jar',
              sha1: 'newsha2713',
              size: 94000000,
            },
          ],
        },
      },
    })
  })

  test('prompts on outdated client and replaces old client jar on Update Now', async () => {
    const { useFrostClientUpdateWatcher, useFrostClientUpdateState } = await import('./frostClientUpdate')
    const scope = effectScope()
    scope.run(() => {
      useFrostClientUpdateWatcher()
    })

    await nextTick()
    await new Promise((r) => setTimeout(r, 10))
    await nextTick()

    const ui = useFrostClientUpdateState()
    expect(ui.pendingUpdate.value?.targetVersion).toBe('2.7.13')
    expect(ui.dialogVisible.value).toBe(true)

    // Cancel closes without modifying files
    ui.dismiss()
    expect(ui.dialogVisible.value).toBe(false)
    expect(mocks.installInstanceFiles).not.toHaveBeenCalled()

    // Manual reopen and Update Now deletes old jar and installs new jar for active version
    ui.openPrompt()
    expect(ui.dialogVisible.value).toBe(true)

    const ok = await ui.applyUpdate()
    expect(ok).toBe(true)
    expect(mocks.installInstanceFiles).toHaveBeenCalledWith({
      path: 'C:/instances/Frost-1.21.11',
      oldFiles: [
        {
          path: 'mods/polyplus-2.7.12+1.21.11.jar',
          hashes: { sha1: 'oldsha' },
          size: 93661832,
        },
      ],
      files: [
        {
          path: 'mods/polyplus-2.7.13+1.21.11.jar',
          hashes: { sha1: 'newsha2713' },
          downloads: ['https://github.com/floorfrost/Frost-Launcher-Client/releases/download/v2.7.13/polyplus-2.7.13%2B1.21.11.jar'],
          size: 94000000,
        },
      ],
    })
    expect(mocks.uninstall).toHaveBeenCalledWith({
      path: 'C:/instances/Frost-1.21.11',
      files: ['C:/instances/Frost-1.21.11/mods/polyplus-2.7.12+1.21.11.jar'],
    })
    expect(ui.dialogVisible.value).toBe(false)
    expect(ui.pendingUpdate.value).toBeUndefined()
    scope.stop()
  })
})
