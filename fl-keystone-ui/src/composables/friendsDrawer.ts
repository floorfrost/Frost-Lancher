import { ref } from 'vue'

export type FriendsDrawerTab = 'friends' | 'invite'

const drawerOpen = ref(false)
const activeTab = ref<FriendsDrawerTab>('friends')
const requestedFriendUid = ref('')

export function useFriendsDrawer() {
  function openDrawer(options?: { tab?: FriendsDrawerTab; friendUid?: string }) {
    if (options?.tab) {
      activeTab.value = options.tab
    } else if (options?.friendUid) {
      activeTab.value = 'friends'
    }
    if (options?.friendUid) {
      requestedFriendUid.value = options.friendUid
    }
    drawerOpen.value = true
  }

  function closeDrawer() {
    drawerOpen.value = false
  }

  function toggleDrawer(options?: { tab?: FriendsDrawerTab }) {
    if (drawerOpen.value) {
      closeDrawer()
    } else {
      openDrawer(options)
    }
  }

  function consumeRequestedFriendUid(): string {
    const uid = requestedFriendUid.value
    requestedFriendUid.value = ''
    return uid
  }

  return {
    isOpen: drawerOpen,
    activeTab,
    requestedFriendUid,
    openDrawer,
    closeDrawer,
    toggleDrawer,
    consumeRequestedFriendUid,
  }
}
