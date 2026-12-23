import { kServiceFactory } from '@/composables'
import { useDialog } from '@/composables/dialog'
import { kInstance } from '@/composables/instance'
import { kInstanceJava } from '@/composables/instanceJava'
import { kInstanceJavaDiagnose } from '@/composables/instanceJavaDiagnose'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { kInstanceModsContext } from '@/composables/instanceMods'
import { kInstanceResourcePacks } from '@/composables/instanceResourcePack'
import { kInstanceSave } from '@/composables/instanceSave'
import { kInstanceShaderPacks } from '@/composables/instanceShaderPack'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { kInstanceVersion } from '@/composables/instanceVersion'
import { kInstanceVersionInstall } from '@/composables/instanceVersionInstall'
import { useInstanceVersionServerInstall } from '@/composables/instanceVersionServerInstall'
import { kInstances } from '@/composables/instances'
import { kJavaContext } from '@/composables/java'
import { kModDependenciesCheck } from '@/composables/modDependenciesCheck'
import { kModLibCleaner } from '@/composables/modLibCleaner'
import { kModUpgrade } from '@/composables/modUpgrade'
import { kModrinthAuthenticatedAPI } from '@/composables/modrinthAuthenticatedAPI'
import { useNotifier } from '@/composables/notifier'
import { kSWRVConfig } from '@/composables/swrvConfig'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { injection } from '@/util/inject'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

/**
 * Synchronously captures all Vue setup injections required by the agent runtime
 * and its tool factory so heavy modules (pi-ai, pi-agent-core, tools) can load lazily.
 */
export function captureAgentRuntimeDeps() {
  const { notify } = useNotifier()
  const { show: showAddInstanceDialog } = useDialog(AddInstanceDialogKey)
  const { show: showDeleteInstanceDialog } = useDialog('delete-instance')
  const { install: installServerVersion } = useInstanceVersionServerInstall()

  return {
    serviceFactory: injection(kServiceFactory),
    instances: injection(kInstances),
    instance: injection(kInstance),
    instanceVersion: injection(kInstanceVersion),
    instanceVersionInstall: injection(kInstanceVersionInstall),
    instanceJava: injection(kInstanceJava),
    instanceMods: injection(kInstanceModsContext),
    resourcePacks: injection(kInstanceResourcePacks),
    shaderPacks: injection(kInstanceShaderPacks),
    saves: injection(kInstanceSave),
    user: injection(kUserContext),
    instanceLaunch: injection(kInstanceLaunch),
    dependencyCheck: injection(kModDependenciesCheck),
    libraryCleaner: injection(kModLibCleaner),
    modUpgrade: injection(kModUpgrade),
    java: injection(kJavaContext),
    instanceJavaDiagnose: injection(kInstanceJavaDiagnose),
    modrinthAuthenticatedAPI: injection(kModrinthAuthenticatedAPI),
    swrvConfig: injection(kSWRVConfig),
    installServerVersion,
    notify,
    showAddInstanceDialog,
    showDeleteInstanceDialog,
    userMenu: useUserMenuControl(),
    i18n: useI18n(),
    router: useRouter(),
  }
}

export type AgentRuntimeDeps = ReturnType<typeof captureAgentRuntimeDeps>
