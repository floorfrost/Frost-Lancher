import { AUTHORITY_DEV, AuthorityMetadata, UserProfile } from '@xmcl/runtime-api'
import { offline } from '@xmcl/user'
import { LauncherAppPlugin } from '~/app'
import { ImageStorage } from '~/infra'
import { UserService } from './UserService'
import { kUserTokenStorage } from './userTokenStore'
import { getUUID } from './utils/offlineUser'

export const pluginOffineUser: LauncherAppPlugin = async (app) => {
  const OFFLINE_USER_ID = 'OFFLINE'

  const userService = await app.registry.get(UserService)
  const userTokenStorage = await app.registry.get(kUserTokenStorage)
  const imageStore = await app.registry.get(ImageStorage)
  userService.getUserState().then((state) => {
    const offlineUsers = state.users[OFFLINE_USER_ID]
    if (offlineUsers) {
      let modified = false
      for (const [k, v] of Object.entries(offlineUsers.profiles)) {
        const expectedUUID = getUUID(v.name)
        if (k !== expectedUUID) {
          modified = true
          v.id = expectedUUID
          delete offlineUsers.profiles[k]
          offlineUsers.profiles[expectedUUID] = v
        }
      }
      if (modified) {
        state.userProfile(offlineUsers)
      }
    }
  })
  userService.registerAccountSystem(AUTHORITY_DEV, {
    async login({ username, properties }) {
      const auth = offline(username, properties?.uuid)
      auth.selectedProfile.id = getUUID(username)

      const existed = userService.state.users[OFFLINE_USER_ID]
      const profiles = existed ? { ...existed.profiles } : {}
      for (const p of auth.availableProfiles) {
        profiles[p.id] = {
          name: p.name,
          id: p.id,
          uploadable: ['cape', 'skin'],
          textures: {
            SKIN: {
              url: '',
              metadata: {},
            },
          },
        }
      }

      const profile: UserProfile = {
        id: OFFLINE_USER_ID,
        invalidated: false,
        selectedProfile: auth.selectedProfile.id,
        profiles,
        expiredAt: Number.MAX_SAFE_INTEGER / 100 * 95,
        authority: AUTHORITY_DEV,
        username: OFFLINE_USER_ID,
      }
      await userTokenStorage.put(profile, auth.accessToken)

      return profile
    },
    async setSkin(p, gameProfile, { skin, cape }) {
      const persistTextureUrl = async (rawUrl: string): Promise<string> => {
        if (rawUrl.startsWith('data:')) {
          const comma = rawUrl.indexOf(',')
          if (comma >= 0) {
            const buf = Buffer.from(rawUrl.substring(comma + 1), 'base64')
            return await imageStore.addImage(buf)
          }
        }
        if (rawUrl.startsWith('http://launcher/media?')) {
          try {
            const filePath = new URL(rawUrl).searchParams.get('path')
            if (filePath) {
              return await imageStore.addImage(filePath)
            }
          } catch {
            // fall through
          }
        }
        if (!rawUrl.startsWith('http')) {
          return await imageStore.addImage(rawUrl)
        }
        return rawUrl
      }

      if (skin !== undefined) {
        if (skin) {
          const url = await persistTextureUrl(skin.url)
          gameProfile.textures.SKIN.url = url
          gameProfile.textures.SKIN.metadata = { model: skin.slim ? 'slim' : 'steve' }
        } else {
          gameProfile.textures.SKIN.url = ''
          gameProfile.textures.SKIN.metadata = undefined
        }
      }
      if (cape !== undefined) {
        if (cape) {
          const url = await persistTextureUrl(cape)
          gameProfile.textures.CAPE = { url }
        } else {
          gameProfile.textures.CAPE = undefined
        }
      }
      return p
    },
    async refresh(p) { return p },
    getSupporetedAuthorityMetadata: function (allowThirdparty: boolean): AuthorityMetadata[] {
      if (!allowThirdparty) return []
      return [
        {
          authority: AUTHORITY_DEV,
          flow: ['anonymous'],
          kind: 'builtin',
        }
      ]
    }
  })
}
