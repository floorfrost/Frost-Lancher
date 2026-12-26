import { describe, expect, it } from 'vitest'
import {
  MAX_ERROR_LOG_LINES,
  appendBoundedErrorLines,
  createBoundedLaunchOutputBuffer,
  shouldBroadcastProcessLogs,
  shouldIncludeAuthlibDebugFlag,
} from './launchLogging'

describe('launchLogging', () => {
  it('gates authlib debug flag to dev builds or explicit showLog', () => {
    expect(shouldIncludeAuthlibDebugFlag(false, false)).toBe(false)
    expect(shouldIncludeAuthlibDebugFlag(false, undefined)).toBe(false)
    expect(shouldIncludeAuthlibDebugFlag(false, true)).toBe(true)
    expect(shouldIncludeAuthlibDebugFlag(true, false)).toBe(true)
  })

  it('skips renderer IPC log broadcasting for silent client launches', () => {
    expect(shouldBroadcastProcessLogs('client', false)).toBe(false)
    expect(shouldBroadcastProcessLogs('client', undefined)).toBe(false)
    expect(shouldBroadcastProcessLogs('client', true)).toBe(true)
    expect(shouldBroadcastProcessLogs('server', false)).toBe(true)
  })

  it('caps launch output buffers while keeping recent tail lines', () => {
    const buffer = createBoundedLaunchOutputBuffer(40)
    expect(buffer.build()).toBe('')

    buffer.append('stdout', 'line-1\n')
    buffer.append('stderr', 'line-2\n')
    buffer.append('stdout', 'line-3-latest-entry\n')

    const built = buffer.build()
    expect(built.startsWith('[earlier output truncated]\n')).toBe(true)
    expect(built).toContain('[stdout] line-3-latest-entry\n')
    expect(built).not.toContain('line-1')

    const singleOversized = createBoundedLaunchOutputBuffer(20)
    singleOversized.append('stdout', '0123456789abcdefghijtail')
    const oversizedBuilt = singleOversized.build()
    expect(oversizedBuilt).toBe('[earlier output truncated]\n456789abcdefghijtail')
  })

  it('caps accumulated error log lines at MAX_ERROR_LOG_LINES', () => {
    const errorLogs: string[] = []
    appendBoundedErrorLines(errorLogs, 'a\nb\nc', '\n', 4)
    appendBoundedErrorLines(errorLogs, 'd\ne', '\n', 4)
    expect(errorLogs).toEqual(['b', 'c', 'd', 'e'])

    const defaultCapLogs: string[] = []
    const many = Array.from({ length: MAX_ERROR_LOG_LINES + 25 }, (_, i) => `err-${i}`).join('\n')
    appendBoundedErrorLines(defaultCapLogs, many, '\n')
    expect(defaultCapLogs).toHaveLength(MAX_ERROR_LOG_LINES)
    expect(defaultCapLogs[0]).toBe('err-25')
    expect(defaultCapLogs[defaultCapLogs.length - 1]).toBe(`err-${MAX_ERROR_LOG_LINES + 24}`)
  })
})
