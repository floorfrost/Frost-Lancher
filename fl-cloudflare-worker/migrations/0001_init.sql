-- Frost Launcher & Frost Client Cloudflare D1 Schema

CREATE TABLE IF NOT EXISTS frost_users (
  uid TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  display_name_lower TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  email_lower TEXT NOT NULL DEFAULT '',
  friend_code TEXT NOT NULL,
  photo_url TEXT NOT NULL DEFAULT '',
  mc_username TEXT,
  mc_uuid TEXT,
  eos_product_user_id TEXT,
  online INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_frost_users_friend_code ON frost_users(friend_code);
CREATE INDEX IF NOT EXISTS idx_frost_users_email_lower ON frost_users(email_lower);
CREATE INDEX IF NOT EXISTS idx_frost_users_name_lower ON frost_users(display_name_lower);
CREATE INDEX IF NOT EXISTS idx_frost_users_mc_username ON frost_users(mc_username);

CREATE TABLE IF NOT EXISTS friend_requests (
  id TEXT PRIMARY KEY,
  from_uid TEXT NOT NULL,
  from_name TEXT NOT NULL,
  from_email TEXT NOT NULL DEFAULT '',
  from_code TEXT NOT NULL,
  to_uid TEXT NOT NULL,
  to_name TEXT NOT NULL,
  to_email TEXT NOT NULL DEFAULT '',
  to_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests(from_uid, status);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_uid, status);

CREATE TABLE IF NOT EXISTS frost_chats (
  chat_key TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('dm', 'group')),
  name TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_message_sender TEXT,
  last_message_content TEXT,
  last_message_sent_at INTEGER
);

CREATE TABLE IF NOT EXISTS frost_chat_members (
  chat_key TEXT NOT NULL,
  uid TEXT NOT NULL,
  read_at INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (chat_key, uid)
);

CREATE INDEX IF NOT EXISTS idx_frost_chat_members_uid ON frost_chat_members(uid);

CREATE TABLE IF NOT EXISTS frost_chat_messages (
  id TEXT PRIMARY KEY,
  chat_key TEXT NOT NULL,
  sender TEXT NOT NULL,
  content TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  edited_at INTEGER,
  session_invite_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_frost_chat_messages_chat_sent ON frost_chat_messages(chat_key, sent_at);

CREATE TABLE IF NOT EXISTS user_wardrobe (
  uid TEXT PRIMARY KEY,
  equipped_cape_id TEXT,
  equipped_skin_id TEXT,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_custom_capes (
  uid TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  animated INTEGER NOT NULL DEFAULT 0,
  built_in INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT,
  uploaded_by_uid TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, id)
);

CREATE INDEX IF NOT EXISTS idx_user_custom_capes_uid_created ON user_custom_capes(uid, created_at DESC);

CREATE TABLE IF NOT EXISTS community_skins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  slim INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT,
  uploaded_by_uid TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_community_skins_created ON community_skins(created_at DESC);

CREATE TABLE IF NOT EXISTS player_cosmetics (
  username_lower TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  uid TEXT,
  skin_url TEXT,
  slim INTEGER NOT NULL DEFAULT 0,
  cape_url TEXT,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS owner_updates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  author_uid TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_updates_expires ON owner_updates(expires_at, created_at DESC);

CREATE TABLE IF NOT EXISTS partner_servers_state (
  key TEXT PRIMARY KEY,
  configured INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  updated_by_email TEXT,
  updated_by_uid TEXT,
  servers_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS together_rooms (
  room_id TEXT PRIMARY KEY,
  room_session_id TEXT,
  name TEXT NOT NULL,
  host_uid TEXT NOT NULL,
  host_name TEXT NOT NULL,
  master_peer_id TEXT,
  status TEXT NOT NULL CHECK(status IN ('open', 'waiting-master', 'closed')),
  max_peers INTEGER NOT NULL DEFAULT 8,
  revision INTEGER NOT NULL DEFAULT 1,
  invited_uids_json TEXT NOT NULL DEFAULT '{}',
  accepted_uids_json TEXT NOT NULL DEFAULT '{}',
  declined_uids_json TEXT NOT NULL DEFAULT '{}',
  hosted_server_json TEXT,
  eos_product_user_id TEXT,
  eos_session_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_together_rooms_host_updated ON together_rooms(host_uid, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_together_rooms_status_updated ON together_rooms(status, updated_at DESC);
