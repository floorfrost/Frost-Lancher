import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import { ModuleKind, transpileModule } from 'typescript'
import { kNotificationQueue, LocalNotification } from '../composables/notifier'

const source = readFileSync(new URL('./AppNotifier.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)
const compiled = transpileModule(compileScript(descriptor, {
  id: 'app-notifier-test', inlineTemplate: true,
}).content, { compilerOptions: { module: ModuleKind.CommonJS } }).outputText

function mountNotifierHarness(queue: vue.Ref<LocalNotification[]>) {
  const clickHandlers: Array<{ text: string; fn: (...args: any[]) => void }> = []
  let mountedHook: (() => void) | undefined

  const snackbarStub = vue.defineComponent({
    setup: (_, { slots }) => () => {
      const nodes = Object.values(slots).flatMap((slot) => slot?.() ?? [])
      const walk = (vnodes: vue.VNode[]) => {
        for (const v of vnodes) {
          if (v && typeof v === 'object') {
            const props = (v.props ?? {}) as Record<string, any>
            if (typeof props.onClick === 'function') {
              clickHandlers.push({ text: String(props.class ?? 'content'), fn: props.onClick })
            }
            if (Array.isArray(v.children)) walk(v.children as vue.VNode[])
          }
        }
      }
      walk(nodes)
      return vue.h('div', nodes)
    },
  })

  const btnStub = vue.defineComponent({
    setup: (_, { attrs, slots }) => () => {
      const slotNodes = slots.default ? slots.default() : []
      const label = slotNodes.map((v) => String(v?.children ?? '')).join('') || String(attrs.icon ?? 'btn')
      if (typeof attrs.onClick === 'function') {
        clickHandlers.push({ text: label, fn: attrs.onClick as () => void })
      }
      return vue.h('button', Object.values(slots).flatMap((s) => s?.() ?? []))
    },
  })

  const iconStub = vue.defineComponent({
    setup: (_, { slots }) => () => vue.h('span', Object.values(slots).flatMap((s) => s?.() ?? [])),
  })

  const load = (name: string) => {
    if (name === 'vue') return vue
    if (name === 'vue-i18n') return { useI18n: () => ({ t: (k: string) => k }) }
    if (name === '@/directives/sharedTooltip') return { vSharedTooltip: { getSSRProps: () => ({}) } }
    if (name === '../composables/notifier') return { kNotificationQueue }
    if (name === '@/util/inject') return { injection: () => queue }
    if (name === '@/composables/bigPicture') return { useBigPicture: () => ({ isBigPicture: vue.ref(false) }) }
    throw new Error(`Unexpected import: ${name}`)
  }

  const exports: { default?: vue.Component } = {}
  new Function(
    'require', 'exports', 'ref', 'reactive', 'computed', 'watch', 'onMounted', 'onUnmounted', 'shallowRef', 'useI18n',
    compiled,
  )(
    load,
    exports,
    vue.ref,
    vue.reactive,
    vue.computed,
    vue.watch,
    (fn: () => void) => { mountedHook = fn },
    () => {},
    vue.shallowRef,
    () => ({ t: (k: string) => k }),
  )

  const render = async () => {
    clickHandlers.length = 0
    const comp = exports.default as any
    const app = vue.createSSRApp({
      setup() {
        const inner = comp.setup({}, { expose: () => {} })
        mountedHook?.()
        return inner
      },
    })
    app.component('VSnackbar', snackbarStub)
    app.component('VBtn', btnStub)
    app.component('VIcon', iconStub)
    const html = await renderToString(app)
    return html
  }

  return { clickHandlers, render }
}

describe('AppNotifier click routing', () => {
  it('consumes queued notifications on mount, invokes onClick on body click, and supports action buttons', async () => {
    const onClick = vi.fn()
    const onOp = vi.fn()
    const queue = vue.ref<LocalNotification[]>([
      {
        level: 'info',
        title: 'New Update Available!',
        body: 'Frost Launcher 1.0.0 is available. Click to update.',
        onClick,
        operations: [{ text: 'Update Now', icon: 'system_update', handler: onOp }],
      },
    ])

    const harness = mountNotifierHarness(queue)
    const html = await harness.render()
    expect(html).toContain('New Update Available!')
    expect(html).toContain('Update Now')

    const contentClick = harness.clickHandlers.find((h) => h.text.includes('cursor-pointer'))
    expect(contentClick).toBeDefined()
    contentClick!.fn()
    expect(onClick).toHaveBeenCalledOnce()
    expect(queue.value).toHaveLength(0)

    queue.value.push({
      level: 'info',
      title: 'Update Again',
      onClick,
      operations: [{ text: 'Update Now', handler: onOp }],
    })
    await harness.render()
    const actionClick = harness.clickHandlers.find((h) => h.text.includes('Update Now'))
    expect(actionClick).toBeDefined()
    const stopPropagation = vi.fn()
    actionClick!.fn({ stopPropagation } as any)
    expect(stopPropagation).toHaveBeenCalledOnce()
    expect(onOp).toHaveBeenCalledOnce()
    expect(queue.value).toHaveLength(0)
  })
})
