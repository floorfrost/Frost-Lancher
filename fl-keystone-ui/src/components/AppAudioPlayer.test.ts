import { readFileSync } from 'node:fs'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { computed, effectScope, nextTick, ref, watch } from 'vue'

const playerSfc = readFileSync(new URL('./AppAudioPlayer.vue', import.meta.url), 'utf8')

function compilePlayerSetup(initialVolume: number | null, playImpl: () => Promise<void>) {
  const { descriptor } = parse(playerSfc, { filename: 'AppAudioPlayer.vue' })
  const ast = ts.createSourceFile('AppAudioPlayer.setup.ts', descriptor.scriptSetup!.content, ts.ScriptTarget.Latest, true)
  const bodyStatements = ast.statements
    .filter((stmt) => !ts.isImportDeclaration(stmt) && !stmt.getText(ast).startsWith('defineProps'))
    .map((stmt) => stmt.getText(ast))
    .join('\n')
  const js = ts.transpileModule(bodyStatements, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText

  const playing = ref(false)
  const volume = ref(initialVolume ?? 0)
  const ended = ref(false)
  const currentTheme = ref({
    backgroundMusic: [{ url: 'http://xmcl.runtime/assets/Acoustic%20Fury-BeTY_UIf.mp3', mimeType: 'audio/mpeg' }],
  })
  const storage: Record<string, string> = initialVolume !== null ? { audioVolume: String(initialVolume) } : {}
  const fakeAudioEl = {
    muted: true,
    error: null as unknown,
    networkState: 3, // HTMLMediaElement.NETWORK_NO_SOURCE
    currentTime: 0,
    load: vi.fn(),
    play: vi.fn(async () => {
      await playImpl()
      playing.value = true
    }),
    pause: vi.fn(() => {
      playing.value = false
    }),
  }

  vi.stubGlobal('HTMLMediaElement', { NETWORK_NO_SOURCE: 3 })
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (k in storage ? storage[k] : null),
    setItem: (k: string, v: string) => {
      storage[k] = v
    },
  })
  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })

  const scope = effectScope()
  const result = scope.run(() => {
    const fn = new Function(
      'ref',
      'computed',
      'watch',
      'nextTick',
      'onMounted',
      'onBeforeUnmount',
      'injection',
      'useLocalStorage',
      'useMediaControls',
      'getBackgroundMusicDisplayName',
      'kTheme',
      `${js}
      return {
        audio,
        currentTheme,
        currentBackgroundMusics,
        currentUrl,
        displayTitle,
        playing,
        ended,
        volume,
        userWantsPlaying,
        play,
        next,
        prev,
        onTrackEnded,
      }`,
    )

    let onMountedCb: (() => void) | undefined
    const state = fn(
      ref,
      computed,
      watch,
      nextTick,
      (cb: () => void) => { onMountedCb = cb },
      vi.fn(),
      () => ({ currentTheme }),
      (_key: string, init: unknown) => ref(init),
      () => ({ playing, volume, ended }),
      () => 'Acoustic Fury.mp3',
      Symbol('kTheme'),
    )
    state.audio.value = fakeAudioEl
    onMountedCb?.()
    return state
  })!

  return { scope, result, fakeAudioEl, playing, ended, currentTheme }
}

describe('AppAudioPlayer', () => {
  it('makes the song title itself clickable to start and pause playback', () => {
    const { descriptor } = parse(playerSfc, { filename: 'AppAudioPlayer.vue' })
    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: 'AppAudioPlayer.vue',
      id: 'app-audio-player-test',
    })
    expect(templateResult.errors).toEqual([])
    expect(descriptor.template!.content).toContain('data-testid="audio-title-toggle"')
    expect(descriptor.template!.content).toContain('@click="play"')
    expect(descriptor.template!.content).toContain('data-testid="audio-play-toggle"')
    expect(descriptor.template!.content).toContain(':loop="currentBackgroundMusics.length <= 1"')
    expect(descriptor.template!.content).toContain('@ended="onTrackEnded"')
    expect(descriptor.template!.content).toContain(':preload="userWantsPlaying ? \'auto\' : \'metadata\'"')
  })

  it('starts paused by default until the user clicks play', async () => {
    const { scope, result, fakeAudioEl } = compilePlayerSetup(0.45, async () => {})
    await nextTick()

    expect(result.userWantsPlaying.value).toBe(false)
    expect(result.playing.value).toBe(false)
    expect(fakeAudioEl.play).not.toHaveBeenCalled()
    expect(playerSfc).not.toContain('useRenderPause')
    scope.stop()
    vi.unstubAllGlobals()
  })

  it('loops continuously on track end while playing and stops looping when paused', async () => {
    const { scope, result, fakeAudioEl, playing, ended } = compilePlayerSetup(0.45, async () => {})
    result.play()
    await nextTick()
    await nextTick()

    expect(result.playing.value).toBe(true)
    expect(fakeAudioEl.play).toHaveBeenCalledTimes(1)

    fakeAudioEl.currentTime = 42
    playing.value = false
    ended.value = true
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(fakeAudioEl.currentTime).toBe(0)
    expect(fakeAudioEl.play).toHaveBeenCalledTimes(2)
    expect(result.playing.value).toBe(true)

    result.play()
    expect(result.userWantsPlaying.value).toBe(false)
    expect(fakeAudioEl.pause).toHaveBeenCalledTimes(1)

    await result.onTrackEnded()
    expect(fakeAudioEl.play).toHaveBeenCalledTimes(2)
    scope.stop()
    vi.unstubAllGlobals()
  })

  it('restores audible volume, unmutes, calls load() on empty source, and plays when clicked', async () => {
    const { scope, result, fakeAudioEl } = compilePlayerSetup(0, async () => {})
    result.play()
    await nextTick()
    await nextTick()

    expect(result.userWantsPlaying.value).toBe(true)
    expect(result.volume.value).toBeGreaterThan(0)
    expect(fakeAudioEl.muted).toBe(false)
    expect(fakeAudioEl.load).toHaveBeenCalledTimes(1)
    expect(fakeAudioEl.play).toHaveBeenCalledTimes(1)
    expect(result.playing.value).toBe(true)

    result.play()
    expect(result.userWantsPlaying.value).toBe(false)
    expect(fakeAudioEl.pause).toHaveBeenCalledTimes(1)
    scope.stop()
    vi.unstubAllGlobals()
  })
})
