import Home from '@/views/Home.vue'
import HomeActions from '@/views/HomeActions.vue'
import HomeExtension from '@/views/HomeExtension.vue'
import HomeLayout from '@/views/HomeLayout.vue'
import { IS_ANDROID } from '@/composables/platformTarget'
import { useFriendsDrawer } from '@/composables/friendsDrawer'
import { createRouter, createWebHashHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: HomeLayout,
      children: [
        {
          path: '',
          components: {
            default: Home,
            extensions: HomeExtension,
            actions: HomeActions,
          },
        },
        {
          path: 'save',
          components: {
            default: () => import('@/views/Save.vue'),
            extensions: () => import('@/views/SaveExtension.vue'),
            actions: () => import('@/views/SaveActions.vue'),
          },
        },
        {
          path: 'mods',
          components: {
            default: () => import('@/views/Mod.vue'),
            extensions: () => import('@/views/ModExtension.vue'),
            actions: () => import('@/views/ModActions.vue'),
          },
        },
        {
          path: 'resourcepacks',
          components: {
            default: () => import('@/views/ResourcePack.vue'),
            extensions: () => import('@/views/ResourcePackExtension.vue'),
            actions: () => import('@/views/ResourcePackActions.vue'),
          },
        },
        {
          path: 'shaderpacks',
          components: {
            default: () => import('@/views/ShaderPack.vue'),
            extensions: () => import('@/views/ShaderPackExtension.vue'),
            actions: () => import('@/views/ShaderPackActions.vue'),
          },
        },
        {
          path: 'blueprints',
          meta: { blueprintState: true },
          components: {
            default: () => import('@/views/Blueprint.vue'),
            extensions: () => import('@/views/BlueprintExtension.vue'),
            actions: () => import('@/views/BlueprintActions.vue'),
          },
        },
        {
          path: 'screenshots',
          redirect: '/',
        },
        {
          path: 'base-setting',
          components: {
            default: () => import('@/views/BaseSetting.vue'),
            extensions: () => import('@/views/BaseSettingExtension.vue'),
            actions: () => import('@/views/BaseSettingActions.vue'),
          },
        },
        {
          path: 'base-setting/modrinth-project',
          redirect: { path: '/base-setting', query: { target: 'modrinth-project' } },
        },
      ],
    },
    {
      path: '/store',
      component: () => import('@/views/Store.vue'),
      children: [
        {
          path: '',
          component: () => import('@/views/StoreEntry.vue'),
        },
        {
          path: 'modrinth/:id',
          component: () => import('@/views/StoreProjectModrinth.vue'),
          props: (route) => ({ id: route.params.id }),
        },
        {
          path: 'curseforge/:id',
          component: () => import('@/views/StoreProjectCurseforge.vue'),
          props: (route) => ({ id: Number(route.params.id) }),
        },
        {
          path: 'ftb/:id',
          component: () => import('@/views/StoreProjectFeedTheBeast.vue'),
          props: (route) => ({ id: Number(route.params.id) }),
        },
      ],
    },
    {
      path: '/setting',
      component: () => import('@/views/Setting.vue'),
    },
    {
      path: '/servers',
      component: () => import('@/views/Servers.vue'),
    },
    {
      path: '/servers/partners',
      redirect: { path: '/servers', query: { tab: 'partners' } },
    },
    {
      path: '/me',
      component: () => import('@/views/Me.vue'),
      meta: { workspaceSidePanel: true },
    },
    {
      path: '/friends',
      redirect: (to) => {
        if (!IS_ANDROID) {
          useFriendsDrawer().openDrawer({
            tab: to.query.tab === 'invite' ? 'invite' : 'friends',
            friendUid: typeof to.query.friend === 'string' ? to.query.friend : undefined,
          })
        }
        return { path: '/' }
      },
    },
    ...(IS_ANDROID
      ? [
          {
            path: '/multiplayer',
            redirect: '/',
          },
          {
            path: '/frost-ai',
            redirect: '/',
          },
          {
            path: '/update-logs',
            component: () => import('@/views/android/AndroidUpdateLogsView.vue'),
          },
        ]
      : [
          {
            path: '/multiplayer',
            component: () => import('@/views/MultiplayerDesktop.vue'),
            meta: { workspaceSidePanel: true },
          },
        ]),
    {
      path: '/update-notes',
      component: () => import('@/views/UpdateNotes.vue'),
    },
  ],
})

router.afterEach((to) => {
  document.title = `Frost Launcher - ${to.fullPath}`
})
