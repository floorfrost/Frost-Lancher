import { Session, session, net } from 'electron'
import { existsSync, statSync } from 'fs'
import { createReadStream } from 'fs-extra'
import { join } from 'path'
import { Readable } from 'stream'
import { pathToFileURL } from 'url'
import type ElectronLauncherApp from './ElectronLauncherApp'
import { HAS_DEV_SERVER, HOST } from './constant'
import { getRuntimeStaticMimeType, parseHttpByteRange, resolveRuntimeRendererAssetPath } from './runtimeStaticMime'

export class ElectronSession {
  private cached: Record<string, Session> = {}
  private proxy: string = ''

  constructor(private app: ElectronLauncherApp) { }

  #resolve(url: string): Session {
    const parsed = new URL(url)
    if (parsed.hostname === HOST) {
      if (existsSync(join(this.app.appDataPath, 'Partitions', 'main'))) {
        return session.fromPartition('persist:main')
      } else {
        return session.defaultSession
      }
    }
    return session.fromPartition(`persist:${parsed.hostname}`)
  }

  setProxy(proxy: string) {
    this.proxy = proxy

    for (const [, sess] of Object.entries(this.cached)) {
      sess.setProxy(proxy ? { proxyRules: proxy } : { mode: 'system' })
    }
  }

  getSession(url: string) {
    if (this.cached[url]) {
      return this.cached[url]
    }

    const ua = this.app.userAgent
    const sess = this.#resolve(url)

    sess.setUserAgent(ua)
    sess.setProxy(this.proxy ? { proxyRules: this.proxy } : { mode: 'system' })

    if (sess !== session.defaultSession) {
      for (const e of session.defaultSession.extensions.getAllExtensions()) {
        sess.extensions.loadExtension(e.path)
      }
    }

    const handler = async (request: Request): Promise<Response> => {
      const url = new URL(request.url)
      if (url.host === HOST && !HAS_DEV_SERVER) {
        const rendererRoot = join(__dirname, 'renderer')
        let realPath = resolveRuntimeRendererAssetPath(rendererRoot, url.pathname)
        if (!realPath) {
          return new Response('Not Found', { status: 404 })
        }
        if (realPath.includes('app.asar')) {
          const unpacked = realPath.replace('app.asar', 'app.asar.unpacked')
          if (existsSync(unpacked)) {
            realPath = unpacked
          }
        }
        if (!existsSync(realPath) && (url.pathname.includes('bg1') || url.pathname.endsWith('.mp4'))) {
          const resourcePath = join(process.resourcesPath, 'bg1.mp4')
          if (existsSync(resourcePath)) {
            realPath = resourcePath
          }
        }
        if (!existsSync(realPath)) {
          return new Response('Not Found', { status: 404 })
        }
        const stat = statSync(realPath)
        const mimeType = getRuntimeStaticMimeType(url.pathname)

        const range = request.headers.get('range')
        if (range && (mimeType.startsWith('video/') || mimeType.startsWith('audio/'))) {
          const parsedRange = parseHttpByteRange(range, stat.size)
          if (!parsedRange) {
            return new Response(null, {
              status: 416,
              headers: {
                'Content-Range': `bytes */${stat.size}`,
                'Accept-Ranges': 'bytes',
              },
            })
          }
          const { start, end, length } = parsedRange
          const stream = createReadStream(realPath, { start, end })
          return new Response(Readable.toWeb(stream) as any, {
            status: 206,
            headers: {
              'Content-Range': `bytes ${start}-${end}/${stat.size}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': length.toString(),
              'Content-Type': mimeType,
            },
          })
        }

        return new Response(Readable.toWeb(createReadStream(realPath)) as any, {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Content-Length': stat.size.toString(),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
        })
      }
      request.headers.append('User-Agent', ua)

      const headers = {} as Record<string, string>
      request.headers.forEach((value, key) => {
        headers[key] = value
      })

      const adaptRequestBody = () => {
        if (!request.body) return undefined
        const readable = Readable.fromWeb(request.body as any)
        readable.on('error', (err: any) => {
          if (err && (err.code === 'ERR_INVALID_STATE' || err.message === 'Invalid state: Controller is already closed')) {
            return
          }
          readable.destroy(err)
        })
        return readable
      }

      const response = await this.app.protocol.handle({
        url: new URL(url),
        method: request.method,
        headers: headers,
        body: adaptRequestBody() as any,
        signal: request.signal,
        cache: request.cache,
      })

      response.headers['access-control-allow-origin'] = ['*']

      return new Response(response.body instanceof Readable ? Readable.toWeb(response.body) as any : response.body, {
        status: response.status,
        headers: response.headers,
      })
    }

    sess.protocol.handle('http', handler)
    sess.protocol.handle('https', handler)

    this.cached[url] = sess

    return sess
  }
}
