export interface PushEvent {
  type: string
  [key: string]: unknown
}

/**
 * Push a real-time JSON event only to recipients currently marked online in D1.
 */
export async function pushToOnlineUsers(
  env: Env,
  uids: string[],
  event: PushEvent,
): Promise<void> {
  const unique = Array.from(new Set(uids.map((u) => u.trim()).filter(Boolean)))
  if (unique.length === 0) return

  const payload = JSON.stringify(event)
  const placeholders = unique.map(() => '?').join(', ')
  const { results } = await env.DB.prepare(
    `SELECT uid FROM frost_users WHERE uid IN (${placeholders}) AND online = 1 LIMIT 50`,
  )
    .bind(...unique)
    .all<{ uid: string }>()

  if (results.length === 0) return
  await Promise.allSettled(
    results.map((row) => env.USER_HUB.getByName(row.uid).pushEvent(payload)),
  )
}

/**
 * Push a real-time JSON event to all accepted online friends of `uid`.
 */
export async function notifyOnlineFriends(
  env: Env,
  uid: string,
  event: PushEvent,
): Promise<void> {
  const { results } = await env.DB.prepare(
    `SELECT CASE WHEN fr.from_uid = ? THEN fr.to_uid ELSE fr.from_uid END AS friend_uid
     FROM friend_requests fr
     JOIN frost_users u
       ON u.uid = (CASE WHEN fr.from_uid = ? THEN fr.to_uid ELSE fr.from_uid END)
     WHERE (fr.from_uid = ? OR fr.to_uid = ?)
       AND fr.status = 'accepted'
       AND u.online = 1
     LIMIT 50`,
  )
    .bind(uid, uid, uid, uid)
    .all<{ friend_uid: string }>()

  if (results.length === 0) return
  const payload = JSON.stringify(event)
  await Promise.allSettled(
    results.map((row) => env.USER_HUB.getByName(row.friend_uid).pushEvent(payload)),
  )
}
