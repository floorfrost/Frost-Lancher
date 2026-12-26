import { describe, expect, test, vi } from 'vitest'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT } from './authority'
import { generateLaunchOptionsWithGlobal } from './launch'

function createBaseArgs(overrides: Partial<Parameters<typeof generateLaunchOptionsWithGlobal>[3]> = {}) {
  return {
    token: 't1',
    operationId: 'op1',
    javaPath: '/usr/bin/java',
    globalEnv: {},
    globalVmOptions: [],
    globalMcOptions: [],
    globalPrependCommand: '',
    globalAssignMemory: false as boolean | 'auto',
    globalMinMemory: 0,
    globalMaxMemory: 0,
    modCount: 0,
    getOrInstallAuthlibInjector: vi.fn(async () => '/authlib.jar'),
    track: vi.fn((_t, op) => op()) as any,
    ...overrides,
  }
}

const dummyInstance = {
  path: '/inst/test',
  name: 'test',
  runtime: { minecraft: '1.21.1' },
} as any

const dummyUser = {
  id: 'u1',
  username: 'player',
  authority: 'https://authserver.mojang.com',
  profiles: {},
} as any

describe('generateLaunchOptionsWithGlobal memory assignment', () => {
  test('sets paired minMemory and maxMemory in auto mode based on modCount', async () => {
    const options = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      dummyUser,
      '1.21.1',
      createBaseArgs({
        globalAssignMemory: 'auto',
        modCount: 50,
      }),
    )

    expect(options.minMemory).toBe(3072)
    expect(options.maxMemory).toBe(4096)
  })

  test('leaves minMemory and maxMemory undefined when assignMemory is false', async () => {
    const options = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      dummyUser,
      '1.21.1',
      createBaseArgs({
        globalAssignMemory: false,
        globalMinMemory: 1024,
        globalMaxMemory: 4096,
      }),
    )

    expect(options.minMemory).toBeUndefined()
    expect(options.maxMemory).toBeUndefined()
  })
})

describe('generateLaunchOptionsWithGlobal yggdrasilAgent with Frost capes', () => {
  test('attaches yggdrasilAgent for Microsoft user when frostCustomCapeUrl is provided', async () => {
    const options = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      { ...dummyUser, authority: AUTHORITY_MICROSOFT },
      '1.21.1',
      createBaseArgs({
        overrides: { frostCustomCapeUrl: 'data:image/png;base64,iVBORw0KGgo=' },
      }),
    )

    expect(options.yggdrasilAgent).toEqual({
      jar: '/authlib.jar',
      server: AUTHORITY_MICROSOFT,
    })
  })

  test('does not attach yggdrasilAgent for Microsoft user without frostCustomCapeUrl', async () => {
    const options = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      { ...dummyUser, authority: AUTHORITY_MICROSOFT },
      '1.21.1',
      createBaseArgs(),
    )

    expect(options.yggdrasilAgent).toBeUndefined()
  })

  test('attaches yggdrasilAgent for offline user regardless of frostCustomCapeUrl', async () => {
    const options = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      { ...dummyUser, authority: AUTHORITY_DEV },
      '1.21.1',
      createBaseArgs(),
    )

    expect(options.yggdrasilAgent).toEqual({
      jar: '/authlib.jar',
      server: AUTHORITY_DEV,
    })
  })
})

describe('generateLaunchOptionsWithGlobal graphicsBackend', () => {
  test('defaults graphicsBackend to opengl and forwards vulkan when selected', async () => {
    const defaultOptions = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      dummyUser,
      '1.21.11',
      createBaseArgs(),
    )
    expect(defaultOptions.graphicsBackend).toBe('opengl')

    const vulkanOptions = await generateLaunchOptionsWithGlobal(
      dummyInstance,
      dummyUser,
      '1.21.11',
      createBaseArgs({ globalGraphicsBackend: 'vulkan' }),
    )
    expect(vulkanOptions.graphicsBackend).toBe('vulkan')
  })
})
