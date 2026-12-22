import { useNotifier } from '@/composables/notifier'
import { kInstances } from '@/composables/instances'
import { useService } from '@/composables/service'
import { resolveCurseforgeEntry, resolveModrinthEntry } from '@/composables/collectionResolver'
import type { StoreProjectType } from '@/composables/useSearchedItems'
import { clientCurseforgeV1, clientModrinthV2 } from '@/util/clients'
import { injection } from '@/util/inject'
import type { Instance } from '@xmcl/instance'
import {
  type CollectionContentType,
  InstanceModsServiceKey,
  InstanceResourcePacksServiceKey,
  InstanceSavesServiceKey,
  InstanceShaderPacksServiceKey,
  MarketType,
} from '@xmcl/runtime-api'

export const STORE_CONTENT_TYPES: ReadonlyArray<{
  id: StoreProjectType
  label: string
  singular: string
}> = [
  { id: 'modpack', label: 'Modpacks', singular: 'Modpack' },
  { id: 'mod', label: 'Mods', singular: 'Mod' },
  { id: 'resourcepack', label: 'Resource Packs', singular: 'Resource Pack' },
  { id: 'shader', label: 'Shaders', singular: 'Shader' },
  { id: 'datapack', label: 'Data Packs', singular: 'Data Pack' },
]

export function resolveStoreProjectType(rawType?: unknown): StoreProjectType {
  const value = Array.isArray(rawType) ? rawType[0] : rawType
  switch (value) {
    case 'mod':
    case 'resourcepack':
    case 'shader':
    case 'datapack':
    case 'modpack':
      return value
    default:
      return 'modpack'
  }
}

export function curseforgeClassIdToProjectType(classId?: number | null): StoreProjectType {
  switch (classId) {
    case 6:
      return 'mod'
    case 12:
      return 'resourcepack'
    case 6552:
      return 'shader'
    case 6945:
      return 'datapack'
    default:
      return 'modpack'
  }
}

export function getInstanceLoaders(instance?: Instance): string[] {
  if (!instance?.runtime) return []
  const loaders: string[] = []
  if (instance.runtime.fabricLoader) loaders.push('fabric')
  if (instance.runtime.forge) loaders.push('forge')
  if (instance.runtime.neoForged) loaders.push('neoforge')
  if (instance.runtime.quiltLoader) loaders.push('quilt')
  return loaders
}

function toResolverContentType(projectType: StoreProjectType): CollectionContentType {
  switch (projectType) {
    case 'resourcepack':
      return 'resourcepacks'
    case 'shader':
      return 'shaderpacks'
    case 'datapack':
      return 'resourcepacks'
    default:
      return 'mods'
  }
}

export interface InstallResourceVersionOptions {
  provider: 'modrinth' | 'curseforge'
  projectType: Exclude<StoreProjectType, 'modpack'>
  versionId?: string
  fileId?: number
  icon?: string
  title?: string
  instancePath?: string
}

export interface InstallLatestResourceOptions {
  provider: 'modrinth' | 'curseforge'
  projectId: string
  projectType: Exclude<StoreProjectType, 'modpack'>
  icon?: string
  title?: string
  instancePath?: string
}

export function useOneClientStoreInstall() {
  const { notify } = useNotifier()
  const { instances, selectedInstance } = injection(kInstances)
  const { installFromMarket: installMod } = useService(InstanceModsServiceKey)
  const { installFromMarket: installResourcePack } = useService(InstanceResourcePacksServiceKey)
  const { installFromMarket: installShaderPack } = useService(InstanceShaderPacksServiceKey)
  const { getInstanceSaves, installDatapackFromMarket } = useService(InstanceSavesServiceKey)

  function resolveTargetInstance(instancePath?: string): Instance | undefined {
    const targetPath = instancePath || selectedInstance.value
    return instances.value.find(inst => inst.path === targetPath) || instances.value[0]
  }

  async function installResourceVersion(options: InstallResourceVersionOptions): Promise<boolean> {
    const targetInstance = resolveTargetInstance(options.instancePath)
    if (!targetInstance) {
      notify({
        level: 'warning',
        title: options.title || 'No instance',
        body: 'Create or select an instance before installing.',
      })
      return false
    }

    if (options.projectType === 'datapack') {
      const saves = await getInstanceSaves(targetInstance.path)
      if (!saves.length) {
        notify({
          level: 'warning',
          title: options.title || 'Data Pack',
          body: `Create a world in "${targetInstance.name}" before installing a data pack.`,
        })
        return false
      }
      const savePath = saves[0].path
      if (options.provider === 'modrinth' && options.versionId) {
        await installDatapackFromMarket({
          market: MarketType.Modrinth,
          savePath,
          version: { versionId: options.versionId, icon: options.icon },
        })
      } else if (options.provider === 'curseforge' && options.fileId) {
        await installDatapackFromMarket({
          market: MarketType.CurseForge,
          savePath,
          file: { fileId: options.fileId, icon: options.icon },
        })
      }
      notify({
        level: 'success',
        title: options.title || 'Installed',
        body: `Added data pack to "${saves[0].name}" in "${targetInstance.name}".`,
      })
      return true
    }

    const installer = options.projectType === 'resourcepack'
      ? installResourcePack
      : options.projectType === 'shader'
        ? installShaderPack
        : installMod

    if (options.provider === 'modrinth' && options.versionId) {
      await installer({
        market: MarketType.Modrinth,
        instancePath: targetInstance.path,
        version: { versionId: options.versionId, icon: options.icon },
      })
    } else if (options.provider === 'curseforge' && options.fileId) {
      await installer({
        market: MarketType.CurseForge,
        instancePath: targetInstance.path,
        file: { fileId: options.fileId, icon: options.icon },
      })
    } else {
      return false
    }

    notify({
      level: 'success',
      title: options.title || 'Installed',
      body: `Installed to "${targetInstance.name}".`,
    })
    return true
  }

  async function installLatestResource(options: InstallLatestResourceOptions): Promise<boolean> {
    const targetInstance = resolveTargetInstance(options.instancePath)
    if (!targetInstance) {
      notify({
        level: 'warning',
        title: options.title || 'No instance',
        body: 'Create or select an instance before installing.',
      })
      return false
    }

    const resolveTarget = {
      minecraft: targetInstance.runtime.minecraft || '',
      loaders: getInstanceLoaders(targetInstance),
      contentType: toResolverContentType(options.projectType),
    }

    const entry = {
      provider: options.provider,
      projectId: options.projectId,
    }

    let resolved = options.provider === 'modrinth'
      ? await resolveModrinthEntry(entry, resolveTarget, clientModrinthV2)
      : await resolveCurseforgeEntry(entry, resolveTarget, clientCurseforgeV1)

    if (!resolved.candidate && options.projectType !== 'mod' && targetInstance.runtime.minecraft) {
      // Resource/shader/data packs often omit patch version tags; retry unfiltered if exact MC match missed.
      resolved = options.provider === 'modrinth'
        ? await resolveModrinthEntry(entry, { ...resolveTarget, minecraft: '', loaders: [] }, clientModrinthV2)
        : await resolveCurseforgeEntry(entry, { ...resolveTarget, minecraft: '', loaders: [] }, clientCurseforgeV1)
    }

    if (!resolved.candidate) {
      notify({
        level: 'warning',
        title: options.title || 'No compatible release',
        body: `No matching release found for ${targetInstance.name} (${targetInstance.runtime.minecraft || 'any'}). Open details to choose a version manually.`,
      })
      return false
    }

    return installResourceVersion({
      provider: options.provider,
      projectType: options.projectType,
      versionId: resolved.candidate.provider === 'modrinth' ? resolved.candidate.versionId : undefined,
      fileId: resolved.candidate.provider === 'curseforge' ? resolved.candidate.fileId : undefined,
      icon: options.icon,
      title: options.title,
      instancePath: targetInstance.path,
    })
  }

  return {
    instances,
    selectedInstance,
    installResourceVersion,
    installLatestResource,
  }
}
