import { readFileSync } from 'node:fs'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { computed, effectScope, nextTick, ref, watch } from 'vue'

const dialogSfc = readFileSync(new URL('./AppAddInstanceDialog.vue', import.meta.url), 'utf8')
const chooserSfc = readFileSync(new URL('../components/CreateModeChooser.vue', import.meta.url), 'utf8')
const stepConfigSfc = readFileSync(new URL('../components/StepConfig.vue', import.meta.url), 'utf8')
const stepAdvanceSfc = readFileSync(new URL('../components/StepperAdvanceContent.vue', import.meta.url), 'utf8')
const stepServerSfc = readFileSync(new URL('../components/StepServer.vue', import.meta.url), 'utf8')
const androidCreateSfc = readFileSync(new URL('../components/android/AndroidCreateGameContent.vue', import.meta.url), 'utf8')

function runCompiledScriptSetup(initialDialog: string, initialParam: unknown) {
  const { descriptor } = parse(dialogSfc, { filename: 'AppAddInstanceDialog.vue' })
  const ast = ts.createSourceFile('AppAddInstanceDialog.setup.ts', descriptor.scriptSetup!.content, ts.ScriptTarget.Latest, true)
  const bodyStatements = ast.statements
    .filter((stmt) => !ts.isImportDeclaration(stmt))
    .map((stmt) => stmt.getText(ast))
    .join('\n')
  const js = ts.transpileModule(bodyStatements, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText

  const dialogState = ref({ dialog: initialDialog, parameter: initialParam })
  const showImportUrl = vi.fn((param: unknown) => {
    dialogState.value = { dialog: 'import-url', parameter: param }
  })
  const windowController = {
    focus: vi.fn(),
    showOpenDialog: vi.fn(),
  }
  const addEventListener = vi.fn()
  const removeEventListener = vi.fn()
  const creation = {
    data: { edition: 'java', name: '', icon: '', upstream: undefined, runtime: { horizon: '' } },
    canCreate: ref(true),
    create: vi.fn(),
    reset: vi.fn(),
    error: ref(null),
    update: vi.fn(),
    loading: ref(false),
    prepareImport: vi.fn(),
    setUseFrostClient: vi.fn(),
  }

  const useDialog = vi.fn((key: string, onShown?: (p: any) => void) => {
    const isShown = computed({
      get: () => dialogState.value.dialog === key,
      set: (v: boolean) => {
        dialogState.value = v ? { dialog: key, parameter: undefined } : { dialog: '', parameter: undefined }
      },
    })
    const parameter = computed(() => (isShown.value ? dialogState.value.parameter : undefined))
    const show = (param?: unknown) => {
      dialogState.value = { dialog: key, parameter: param }
    }
    const hide = () => {
      if (dialogState.value.dialog === key) {
        dialogState.value = { dialog: '', parameter: undefined }
      }
    }
    if (onShown && isShown.value) {
      onShown(dialogState.value.parameter)
    }
    if (key === 'import-url') {
      return { isShown, show: showImportUrl, hide, parameter }
    }
    return { isShown, show, hide, parameter }
  })

  const scope = effectScope()
  const result = scope.run(() => {
    const fn = new Function(
      'ref',
      'computed',
      'watch',
      'provide',
      'nextTick',
      'onMounted',
      'onUnmounted',
      'useI18n',
      'useRouter',
      'useService',
      'useNotifier',
      'useDialog',
      'useInstanceCreation',
      'useModpackFinishInstall',
      'useHasMinecraftLicense',
      'injection',
      'IS_ANDROID',
      'AddInstanceDialogKey',
      'ImportUrlDialogKey',
      'kUserContext',
      'kInstances',
      'kInstance',
      'kJavaContext',
      'kInstanceVersionInstall',
      'kInstanceCreation',
      'ModpackServiceKey',
      'BedrockServiceKey',
      'HorizonServiceKey',
      'waitModpackFiles',
      'findInstanceForModpack',
      'getFTBTemplateAndFile',
      'isException',
      'ModpackException',
      'getErrorMessage',
      'vSharedTooltip',
      'windowController',
      'window',
      `${js}\nreturn { step, valid, isShown, hide, creationChoice, isImportFlow, showModeChooser, selectCreationChoice, backToChooser, creation }`,
    )

    return fn(
      ref,
      computed,
      watch,
      vi.fn(),
      nextTick,
      vi.fn(),
      vi.fn(),
      () => ({ t: (k: string) => k }),
      () => ({ currentRoute: ref({ path: '/' }), push: vi.fn() }),
      (key: string) => {
        if (key === 'BedrockServiceKey') {
          return { getInstallation: vi.fn(), install: vi.fn(), isSupported: vi.fn().mockResolvedValue(false) }
        }
        if (key === 'HorizonServiceKey') {
          return { isSupported: vi.fn().mockResolvedValue(true) }
        }
        return { openModpack: vi.fn() }
      },
      () => ({ notify: vi.fn() }),
      useDialog,
      () => creation,
      () => vi.fn(),
      () => ({ hasMinecraftLicense: ref(true) }),
      (key: string) => {
        if (key === 'kUserContext') return { gameProfile: ref({ name: 'Steve' }) }
        if (key === 'kInstances') return { instances: ref([]) }
        if (key === 'kInstance') return { path: ref('') }
        if (key === 'kJavaContext') return { all: ref([]) }
        if (key === 'kInstanceVersionInstall') return { fix: vi.fn() }
        return {}
      },
      false,
      'add-instance-dialog',
      'import-url',
      'kUserContext',
      'kInstances',
      'kInstance',
      'kJavaContext',
      'kInstanceVersionInstall',
      'kInstanceCreation',
      'ModpackServiceKey',
      'BedrockServiceKey',
      'HorizonServiceKey',
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(() => false),
      'ModpackException',
      vi.fn((e: unknown) => String(e)),
      {},
      windowController,
      { addEventListener, removeEventListener },
    )
  })!

  return { result, dialogState, showImportUrl, windowController, scope }
}

describe('AppAddInstanceDialog lazy mount & form validation', () => {
  it('compiles AppAddInstanceDialog, CreateModeChooser, StepConfig, StepperAdvanceContent, StepServer, and AndroidCreateGameContent templates without errors', () => {
    for (const [filename, source] of [
      ['AppAddInstanceDialog.vue', dialogSfc],
      ['CreateModeChooser.vue', chooserSfc],
      ['StepConfig.vue', stepConfigSfc],
      ['StepperAdvanceContent.vue', stepAdvanceSfc],
      ['StepServer.vue', stepServerSfc],
      ['AndroidCreateGameContent.vue', androidCreateSfc],
    ] as const) {
      const { descriptor } = parse(source)
      const compiled = compileTemplate({
        source: descriptor.template!.content,
        filename,
        id: `data-v-${filename}`,
      })
      expect(compiled.errors).toEqual([])
    }
  })

  it('uses Vuetify model-value bindings on StepConfig and StepServer v-form', () => {
    expect(stepConfigSfc).toContain(':model-value="valid"')
    expect(stepConfigSfc).toContain('@update:model-value="onUpdate($event !== false)"')
    expect(stepServerSfc).toContain(':model-value="valid"')
    expect(stepServerSfc).toContain("@update:model-value=\"emit('update:valid', $event !== false)\"")
  })

  it('mounts cleanly when add-instance-dialog is already open without TDZ errors', () => {
    const { result, windowController, scope } = runCompiledScriptSetup('add-instance-dialog', undefined)
    expect(result.isShown.value).toBe(true)
    expect(result.step.value).toBe(1)
    expect(result.valid.value).toBe(true)
    expect(result.showModeChooser.value).toBe(true)
    expect(result.creationChoice.value).toBeUndefined()
    expect(windowController.focus).toHaveBeenCalledOnce()

    result.selectCreationChoice('frost-client')
    expect(result.showModeChooser.value).toBe(false)
    expect(result.creationChoice.value).toBe('frost-client')
    expect(result.creation.setUseFrostClient).toHaveBeenCalledWith(true)

    result.backToChooser()
    expect(result.showModeChooser.value).toBe(true)
    expect(result.creationChoice.value).toBeUndefined()

    result.selectCreationChoice('official')
    expect(result.showModeChooser.value).toBe(false)
    expect(result.creationChoice.value).toBe('official')
    expect(result.creation.setUseFrostClient).toHaveBeenCalledWith(false)
    scope.stop()
  })

  it('redirects cleanly to ImportUrlDialog when mounted already open with a URL param', () => {
    const { dialogState, showImportUrl, scope } = runCompiledScriptSetup('add-instance-dialog', 'https://modrinth.com/modpack/fabulously-optimized')
    expect(showImportUrl).toHaveBeenCalledWith('https://modrinth.com/modpack/fabulously-optimized')
    expect(dialogState.value.dialog).toBe('import-url')
    scope.stop()
  })
})
