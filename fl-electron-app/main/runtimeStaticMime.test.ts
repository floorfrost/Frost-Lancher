import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { getRuntimeStaticMimeType, parseHttpByteRange, resolveRuntimeRendererAssetPath } from './runtimeStaticMime'

describe('getRuntimeStaticMimeType', () => {
  it('resolves audio MIME types needed by the built-in background music player', () => {
    expect(getRuntimeStaticMimeType('/assets/Acoustic Fury-BeTY_UIf.mp3')).toBe('audio/mpeg')
    expect(getRuntimeStaticMimeType('/assets/track.MP3?t=1')).toBe('audio/mpeg')
    expect(getRuntimeStaticMimeType('/assets/loop.ogg')).toBe('audio/ogg')
    expect(getRuntimeStaticMimeType('/assets/loop.opus')).toBe('audio/opus')
    expect(getRuntimeStaticMimeType('/assets/effect.wav')).toBe('audio/wav')
    expect(getRuntimeStaticMimeType('/assets/song.m4a')).toBe('audio/mp4')
    expect(getRuntimeStaticMimeType('/assets/song.flac')).toBe('audio/flac')
    expect(getRuntimeStaticMimeType('/assets/song.aac')).toBe('audio/aac')
    expect(getRuntimeStaticMimeType('/assets/song.weba')).toBe('audio/webm')
  })

  it('preserves standard web asset MIME types and returns empty for unknown extensions', () => {
    expect(getRuntimeStaticMimeType('/assets/index.js')).toBe('text/javascript')
    expect(getRuntimeStaticMimeType('/assets/index.css')).toBe('text/css')
    expect(getRuntimeStaticMimeType('/index.html')).toBe('text/html')
    expect(getRuntimeStaticMimeType('/assets/bg.mp4')).toBe('video/mp4')
    expect(getRuntimeStaticMimeType('/assets/logo.webp')).toBe('image/webp')
    expect(getRuntimeStaticMimeType('/assets/folder.v1/noext')).toBe('')
    expect(getRuntimeStaticMimeType('/assets/file.unknown')).toBe('')
  })
})

describe('resolveRuntimeRendererAssetPath', () => {
  const root = resolve('/app/dist/renderer')

  it('decodes percent-encoded asset filenames such as Acoustic%20Fury.mp3', () => {
    expect(resolveRuntimeRendererAssetPath(root, '/assets/Acoustic%20Fury-BeTY_UIf.mp3')).toBe(
      resolve(root, 'assets/Acoustic Fury-BeTY_UIf.mp3'),
    )
    expect(resolveRuntimeRendererAssetPath(root, '/index.html')).toBe(
      resolve(root, 'index.html'),
    )
  })

  it('blocks empty or directory traversal paths outside the renderer root', () => {
    expect(resolveRuntimeRendererAssetPath(root, '/')).toBeNull()
    expect(resolveRuntimeRendererAssetPath(root, '/assets/../../secret.txt')).toBeNull()
    expect(resolveRuntimeRendererAssetPath(root, '/%2e%2e/secret.txt')).toBeNull()
  })
})

describe('parseHttpByteRange', () => {
  const totalSize = 2_801_696

  it('parses open-ended and explicit byte ranges', () => {
    expect(parseHttpByteRange('bytes=0-', totalSize)).toEqual({
      start: 0,
      end: totalSize - 1,
      length: totalSize,
    })
    expect(parseHttpByteRange('bytes=0-1023', totalSize)).toEqual({
      start: 0,
      end: 1023,
      length: 1024,
    })
    expect(parseHttpByteRange('bytes=201248-202247', totalSize)).toEqual({
      start: 201_248,
      end: 202_247,
      length: 1000,
    })
  })

  it('clamps end past EOF and handles suffix byte ranges', () => {
    expect(parseHttpByteRange('bytes=2800000-9999999', totalSize)).toEqual({
      start: 2_800_000,
      end: totalSize - 1,
      length: totalSize - 2_800_000,
    })
    expect(parseHttpByteRange('bytes=-1024', totalSize)).toEqual({
      start: totalSize - 1024,
      end: totalSize - 1,
      length: 1024,
    })
  })

  it('rejects out-of-bounds, inverted, empty, or multi-range headers', () => {
    expect(parseHttpByteRange('bytes=2801696-', totalSize)).toBeNull()
    expect(parseHttpByteRange('bytes=500-100', totalSize)).toBeNull()
    expect(parseHttpByteRange('bytes=-', totalSize)).toBeNull()
    expect(parseHttpByteRange('bytes=0-10, 20-30', totalSize)).toBeNull()
    expect(parseHttpByteRange('items=0-10', totalSize)).toBeNull()
    expect(parseHttpByteRange('bytes=0-10', 0)).toBeNull()
  })
})
