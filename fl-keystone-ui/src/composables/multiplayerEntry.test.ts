import { nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { createMultiplayerEntryController } from './multiplayerEntry'

describe('multiplayer entry', () => {
  it('opens the multiplayer window immediately for an XMCL account', () => {
    const account = ref({ accountId: 'account' })
    const shown = ref(false)
    const openWindow = vi.fn()
    const controller = createMultiplayerEntryController(
      account,
      shown,
      () => {
        shown.value = true
      },
      () => {
        shown.value = false
      },
      openWindow,
    )

    controller.request()

    expect(openWindow).toHaveBeenCalledOnce()
    expect(shown.value).toBe(false)
    controller.dispose()
  })

  it('opens the multiplayer window directly even when no XMCL account is logged in', () => {
    const account = ref<{ accountId: string }>()
    const shown = ref(false)
    const openWindow = vi.fn()
    const controller = createMultiplayerEntryController(
      account,
      shown,
      () => {
        shown.value = true
      },
      () => {
        shown.value = false
      },
      openWindow,
    )

    controller.request()
    expect(shown.value).toBe(false)
    expect(openWindow).toHaveBeenCalledOnce()
    controller.dispose()
  })

  it('closes the login dialog on cancel without opening another window', async () => {
    const account = ref<{ accountId: string }>()
    const shown = ref(true)
    const openWindow = vi.fn()
    const controller = createMultiplayerEntryController(
      account,
      shown,
      () => {
        shown.value = true
      },
      () => {
        shown.value = false
      },
      openWindow,
    )

    controller.cancel()
    await nextTick()
    expect(shown.value).toBe(false)

    account.value = { accountId: 'account' }
    await nextTick()

    expect(openWindow).not.toHaveBeenCalled()
    controller.dispose()
  })

  it('hides the login dialog during a delegated login handoff without spurious opens', async () => {
    const account = ref<{ accountId: string }>()
    const shown = ref(true)
    const openWindow = vi.fn()
    const login = Promise.withResolvers<void>()
    const controller = createMultiplayerEntryController(
      account,
      shown,
      () => {
        shown.value = true
      },
      () => {
        shown.value = false
      },
      openWindow,
    )

    const handoff = controller.handoff(() => login.promise)
    await nextTick()

    expect(shown.value).toBe(false)
    login.resolve()
    await handoff

    expect(shown.value).toBe(false)
    expect(openWindow).not.toHaveBeenCalled()
    controller.dispose()
  })
})