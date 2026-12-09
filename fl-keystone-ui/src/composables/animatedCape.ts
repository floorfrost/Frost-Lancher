import type { SkinViewer } from 'skinview3d'
import { isAnimatedCapeUrl } from './frostCosmetics'

export interface DecodedCapeFrame {
  canvas: HTMLCanvasElement
  durationMs: number
}

/**
 * Checks whether an image has standard Minecraft cape proportions
 * accepted directly by skinview3d (2:1, 22:17, or 23:11).
 */
export function isStandardCapeSize(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false
  return (
    width === 2 * height ||
    width * 17 === height * 22 ||
    width * 11 === height * 23
  )
}

/**
 * Draws an arbitrary image or frame onto a standard 128x64 Minecraft cape UV canvas
 * if it does not already use standard cape proportions, or preserves it 1:1 if it does.
 */
export function normalizeCapeFrameToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  if (isStandardCapeSize(width, height)) {
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(source, 0, 0, width, height)
    }
    return canvas
  }

  // Standard 2x HD cape UV layout (128x64):
  // Back face: (2, 2, 20, 32), Front face: (24, 2, 20, 32)
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, 46, 36)
    ctx.drawImage(source, 2, 2, 20, 32)
    ctx.drawImage(source, 24, 2, 20, 32)
  }
  return canvas
}

async function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load cape image'))
    img.src = url
  })
}

async function decodeAnimatedGifFrames(url: string): Promise<DecodedCapeFrame[]> {
  if (typeof ImageDecoder === 'undefined') {
    const img = await loadHtmlImage(url)
    return [{
      canvas: normalizeCapeFrameToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height),
      durationMs: 100,
    }]
  }

  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to fetch GIF cape (${res.status})`)
  }
  const buffer = await res.arrayBuffer()
  const decoder = new ImageDecoder({ data: buffer, type: 'image/gif' })
  try {
    await decoder.tracks.ready
    const track = decoder.tracks.selectedTrack
    const frameCount = Math.min(Math.max(track?.frameCount ?? 1, 1), 90)
    const frames: DecodedCapeFrame[] = []

    for (let i = 0; i < frameCount; i++) {
      const result = await decoder.decode({ frameIndex: i })
      try {
        const frame = result.image
        const width = frame.displayWidth || frame.codedWidth
        const height = frame.displayHeight || frame.codedHeight
        const durationMs = frame.duration ? Math.max(20, Math.round(frame.duration / 1000)) : 100
        frames.push({
          canvas: normalizeCapeFrameToCanvas(frame, width, height),
          durationMs,
        })
      } finally {
        result.image.close()
      }
    }

    return frames
  } finally {
    decoder.close()
  }
}

/**
 * Converts any cape URL (PNG or animated GIF, standard or arbitrary dimensions) into a
 * static 2:1 Minecraft-compatible PNG data URL (frame 0 for GIFs) so Vanilla, Forge,
 * NeoForge, and non-modpack versions can render the player's chosen cape natively.
 */
export async function toStaticCapePngDataUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined
  try {
    if (isAnimatedCapeUrl(url)) {
      const frames = await decodeAnimatedGifFrames(url)
      if (frames.length > 0) {
        return frames[0].canvas.toDataURL('image/png')
      }
    }
    const img = await loadHtmlImage(url)
    const w = img.naturalWidth || img.width
    const h = img.naturalHeight || img.height
    if (url.startsWith('data:image/png') && isStandardCapeSize(w, h)) {
      return url
    }
    return normalizeCapeFrameToCanvas(img, w, h).toDataURL('image/png')
  } catch {
    return url.startsWith('data:image/png') ? url : undefined
  }
}

export interface CapeAnimationHandle {
  stop: () => void
}

/**
 * Loads a PNG or animated GIF cape onto a SkinViewer instance and returns a cleanup handle.
 */
export function attachCapeToSkinViewer(
  viewer: SkinViewer,
  url: string | undefined,
  options?: {
    isDisposed?: () => boolean
    isPaused?: () => boolean
  },
): CapeAnimationHandle {
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const stop = () => {
    cancelled = true
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  if (!url) {
    viewer.resetCape()
    return { stop }
  }

  if (!isAnimatedCapeUrl(url)) {
    void (async () => {
      try {
        const img = await loadHtmlImage(url)
        if (cancelled || options?.isDisposed?.()) return
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (isStandardCapeSize(w, h)) {
          await viewer.loadCape(img)
        } else {
          await viewer.loadCape(normalizeCapeFrameToCanvas(img, w, h))
        }
      } catch {
        // Fallback to SkinViewer's built-in loader
        if (!cancelled && !options?.isDisposed?.()) {
          await viewer.loadCape(url).catch(() => undefined)
        }
      }
    })()
    return { stop }
  }

  void (async () => {
    try {
      const frames = await decodeAnimatedGifFrames(url)
      if (cancelled || options?.isDisposed?.() || frames.length === 0) return

      await viewer.loadCape(frames[0].canvas)
      if (cancelled || options?.isDisposed?.() || frames.length <= 1) return

      let frameIndex = 0
      const step = () => {
        if (cancelled || options?.isDisposed?.()) return
        if (!options?.isPaused?.()) {
          frameIndex = (frameIndex + 1) % frames.length
          const frame = frames[frameIndex]
          const ctx = viewer.capeCanvas.getContext('2d')
          if (ctx) {
            ctx.clearRect(0, 0, viewer.capeCanvas.width, viewer.capeCanvas.height)
            ctx.drawImage(frame.canvas, 0, 0, viewer.capeCanvas.width, viewer.capeCanvas.height)
            if (viewer.playerObject.cape.map) {
              viewer.playerObject.cape.map.needsUpdate = true
            }
          }
        }
        const delay = frames[frameIndex]?.durationMs ?? 100
        timer = setTimeout(step, delay)
      }

      timer = setTimeout(step, frames[0].durationMs)
    } catch {
      if (!cancelled && !options?.isDisposed?.()) {
        await viewer.loadCape(url).catch(() => undefined)
      }
    }
  })()

  return { stop }
}
