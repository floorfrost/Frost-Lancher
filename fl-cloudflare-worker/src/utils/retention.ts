export const FROST_IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
export const FROST_ONE_DAY_MS = 24 * 60 * 60 * 1000
export const FROST_ONLINE_STALE_MS = 10 * 60_000
export const OWNER_UPDATE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/** Epoch ms of the most recent 00:00:00 IST (UTC+05:30) reset boundary at or before `now`. */
export function getLatestIstMidnightMs(now = Date.now()): number {
  const shifted = now + FROST_IST_OFFSET_MS
  return Math.floor(shifted / FROST_ONE_DAY_MS) * FROST_ONE_DAY_MS - FROST_IST_OFFSET_MS
}

/** True when a DM/group message timestamp belongs to an earlier IST day and should be deleted. */
export function isDmMessageExpiredForIstDay(sentAt: number, now = Date.now()): boolean {
  return !Number.isFinite(sentAt) || sentAt <= 0 || sentAt < getLatestIstMidnightMs(now)
}

export function deriveFrostFriendCode(uid: string): string {
  return uid.trim().slice(0, 8).toUpperCase()
}

export function pairIdOf(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__')
}

export function dmChatKey(uidA: string, uidB: string): string {
  return `dm__${pairIdOf(uidA, uidB)}`
}

export function isFrostUserOnline(onlineFlag: number | boolean | null | undefined, lastSeen: number, now = Date.now()): boolean {
  const flag = onlineFlag === true || onlineFlag === 1
  if (!flag) return false
  if (lastSeen <= 0) return false
  return now - lastSeen <= FROST_ONLINE_STALE_MS
}
