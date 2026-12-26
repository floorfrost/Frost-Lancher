export const MAX_LAUNCH_OUTPUT_LENGTH = 1024 * 1024
export const MAX_ERROR_LOG_LINES = 2000

export function shouldIncludeAuthlibDebugFlag(isDev: boolean, showLog?: boolean): boolean {
  return isDev || Boolean(showLog)
}

export function shouldBroadcastProcessLogs(side: 'client' | 'server', showLog?: boolean): boolean {
  return side === 'server' || Boolean(showLog)
}

export function appendBoundedErrorLines(
  errorLogs: string[],
  chunk: string,
  eol: string,
  maxLines = MAX_ERROR_LOG_LINES,
): void {
  if (maxLines <= 0) {
    errorLogs.length = 0
    return
  }
  const lines = chunk.split(eol)
  errorLogs.push(...lines)
  if (errorLogs.length > maxLines) {
    errorLogs.splice(0, errorLogs.length - maxLines)
  }
}

export function createBoundedLaunchOutputBuffer(maxLength = MAX_LAUNCH_OUTPUT_LENGTH) {
  const chunks: string[] = []
  let length = 0
  let truncated = false

  const append = (stream: 'stdout' | 'stderr', content: string) => {
    const entry = `[${stream}] ${content}`
    chunks.push(entry)
    length += entry.length
    while (length > maxLength && chunks.length > 1) {
      const dropped = chunks.shift()!
      length -= dropped.length
      truncated = true
    }
  }

  const build = () => {
    if (chunks.length === 0) return ''
    const joined = chunks.join('')
    const trimmed = joined.length > maxLength
      ? joined.slice(-maxLength)
      : joined
    return truncated || joined.length > maxLength
      ? `[earlier output truncated]\n${trimmed}`
      : trimmed
  }

  return { append, build }
}
