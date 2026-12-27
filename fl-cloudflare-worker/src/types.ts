export interface FrostUserProfile {
  uid: string
  displayName: string
  displayNameLower: string
  email: string
  emailLower: string
  friendCode: string
  photoURL?: string
  mcUsername?: string
  mcUuid?: string
  eosProductUserId?: string
  updatedAt: number
  online: boolean
  lastSeen: number
}

export type FrostFriendRequestStatus = 'pending' | 'accepted'

export interface FrostFriendRelation {
  id: string
  participants: string[]
  fromUid: string
  fromName: string
  fromEmail: string
  fromCode: string
  toUid: string
  toName: string
  toEmail: string
  toCode: string
  status: FrostFriendRequestStatus
  createdAt: number
  updatedAt: number
}

export interface FrostChatLastMessage {
  sender: string
  content: string
  sentAt: number
}

export interface FrostChatMeta {
  chatKey: string
  kind: 'dm' | 'group'
  name?: string
  members: string[]
  createdAt: number
  updatedAt: number
  lastMessage: FrostChatLastMessage | null
  readAt: Record<string, number>
}

export interface SessionInvitePayload {
  id: number
  sessionId: string
  status: string
  serverAddress?: string
  serverName?: string
}

export interface FrostChatMessage {
  id: string
  chatKey: string
  sender: string
  content: string
  sentAt: number
  editedAt?: number
  sessionInvite?: SessionInvitePayload
}

export interface WardrobeState {
  equippedCapeId?: string
  equippedSkinId?: string
  updatedAt?: number
}

export interface SavedCapeItem {
  id: string
  name: string
  url: string
  animated: boolean
  builtIn: boolean
  uploadedBy?: string
  uploadedByUid?: string
  createdAt: number
}

export interface SavedSkinItem {
  id: string
  name: string
  url: string
  slim: boolean
  uploadedBy?: string
  uploadedByUid?: string
  createdAt: number
}

export interface PlayerCosmeticsEntry {
  username: string
  uid?: string
  skinUrl?: string | null
  slim: boolean
  capeUrl?: string | null
  updatedAt: number
}

export interface FrostOwnerUpdate {
  id: string
  title: string
  description: string
  imageUrl?: string
  authorName: string
  authorEmail: string
  authorUid: string
  createdAt: number
  expiresAt: number
}

export interface PartnerServerEntry {
  id: string
  name: string
  host: string
  port: number
  enabled: boolean
  description?: string
  partnerBenefits?: string
  version?: string
  accountType?: 'cracked' | 'premium'
  region?: string
  tags?: string[]
  updatedAt?: number
}

export interface PartnerServersState {
  configured: boolean
  updatedAt: number
  servers: PartnerServerEntry[]
  updatedByEmail?: string
  updatedByUid?: string
}

export interface FrostHostedServerInfo {
  motd: string
  instanceName?: string
  software?: string
  mcVersion?: string
  port?: number
  directAddress?: string
  lanAddress?: string
  active: boolean
  ready?: boolean
  status?: string
  updatedAt: number
}

export interface TogetherRoomRecord {
  roomId: string
  roomSessionId?: string
  name: string
  hostUid: string
  hostName: string
  masterPeerId?: string
  status: 'open' | 'waiting-master' | 'closed'
  maxPeers: number
  revision: number
  invitedUids: Record<string, boolean>
  acceptedUids: Record<string, boolean>
  declinedUids: Record<string, boolean>
  hostedServer: FrostHostedServerInfo | null
  eosProductUserId?: string
  eosSessionId?: string
  createdAt: number
  updatedAt: number
}
