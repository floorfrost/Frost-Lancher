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
 * Computes CSS transform/layout for displaying the 10x16 back cape face
 * inside an 80x128px preview box across 2:1, 22:17, 23:11, and arbitrary images.
 */
export function computeCapePreviewStyle(textureWidth: number, textureHeight: number): {
  width?: string
  height?: string
  maxWidth?: string
  maxHeight?: string
  transformOrigin?: string
  transform?: string
  objectFit?: 'fill' | 'contain' | 'cover'
} {
  if (textureWidth <= 0 || textureHeight <= 0) {
    return {
      transformOrigin: '0 0',
      transform: 'scale(8) translate(-1px, -1px)',
    }
  }

  let unit = 0
  if (textureWidth === 2 * textureHeight) {
    unit = textureWidth / 64
  } else if (textureWidth * 17 === textureHeight * 22) {
    unit = textureWidth / 22
  } else if (textureWidth * 11 === textureHeight * 23) {
    unit = textureWidth / 46
  }

  if (unit > 0) {
    const scale = 8 / unit
    const offset = -unit
    return {
      width: `${textureWidth}px`,
      height: `${textureHeight}px`,
      maxWidth: 'none',
      maxHeight: 'none',
      transformOrigin: '0 0',
      transform: `scale(${scale}) translate(${offset}px, ${offset}px)`,
    }
  }

  return {
    width: '100%',
    height: '100%',
    objectFit: 'fill',
  }
}

/**
 * Draws an arbitrary image or frame onto a standard 2:1 Minecraft cape UV canvas
 * (`64x32` for `22:17` cropped capes, `128x64` for other aspect ratios), or keeps
 * existing `2:1` textures 1:1.
 */
export function normalizeCapeFrameToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  if (width > 0 && height > 0 && width === 2 * height) {
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(source, 0, 0, width, height)
    }
    return canvas
  }

  if (width > 0 && height > 0 && width * 17 === height * 22) {
    // Cropped 22:17 Mojang-style cape artwork sits at (0, 0) in a standard 64:32 sheet.
    const scale = width / 22
    canvas.width = Math.max(64, Math.round(64 * scale))
    canvas.height = Math.max(32, Math.round(32 * scale))
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.imageSmoothingEnabled = false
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
    if (url.startsWith('data:image/png') && w > 0 && h > 0 && w === 2 * h) {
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
  viewer: SkinViewer | undefined,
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

  if (!viewer || options?.isDisposed?.()) {
    return { stop }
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
