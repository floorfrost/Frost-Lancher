declare module '*.webp' {
  const value: string
  export default value
}

declare module 'grid-layout-plus' {
  export const GridLayout: import('vue').Component<any, any, any, { size: number; remain: number }>
  export const GridItem: import('vue').Component<any, any, any, { w: number }>
}

declare module '@/assets/locales/index.json' {
  type Locale = {
    [range: string]: string
  }
  const locale: Locale
  export = locale
}

declare namespace JSX {
  interface IntrinsicAttributes {
    class?: any
    style?: any
  }
}

declare module '*.png' {
  const value: string
  export default value
}
declare module '*.svg' {
  const value: string
  export default value
}
declare module '*.mp4' {
  const value: string
  export default value
}
declare module '*.mp3' {
  const value: string
  export default value
}

interface File {
  /**
   * The real path to the file on the users filesystem
   */
  path: string
}

declare const multiplayerNetworkDiagnostics: import('@xmcl/runtime-api').NetworkDiagnostics
declare const multiplayerFirebaseRoom: import('../../fl-electron-app/multiplayerFirebaseRoom').MultiplayerFirebaseRoomBridge | undefined
declare const multiplayerFirebaseRelay: import('../../fl-electron-app/multiplayerFirebaseRelay').MultiplayerFirebaseRelayBridge | undefined
declare const togetherServer: import('../../fl-electron-app/togetherServer').TogetherServerBridge | undefined
