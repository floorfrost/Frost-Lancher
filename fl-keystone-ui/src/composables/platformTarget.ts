/**
 * Compile-time platform target flags.
 * Desktop builds keep `IS_ANDROID === false` so Vite tree-shakes Android-only paths.
 */
export const IS_ANDROID = import.meta.env.VITE_FL_TARGET === 'android'

export function hasNativeAndroidBridge(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as { FrostAndroid?: unknown }).FrostAndroid)
}
