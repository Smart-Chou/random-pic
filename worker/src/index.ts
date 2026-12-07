import {getRandomImage} from './api/random'
import {getImageByPath} from './api/img'
import {getCategories} from './api/categories'
import {isRefererAllowed} from './api/referer'
import type { WaitUntilCtx } from './api/cache'

const COMMON_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, Referer',
  'Access-Control-Max-Age': '86400',
  'X-Content-Type-Options': 'nosniff',
}

/** 给任意响应补上 CORS / 安全头（预检和真实请求都需要，否则跨域读不到响应体）。 */
function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(COMMON_HEADERS)) {
    headers.set(name, value)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

/** 精确匹配路由，避免 /api/randomxyz 被当成 /api/random。 */
export function isRoute(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
}

export default {
  async fetch(request: Request, env: Env, ctx: WaitUntilCtx): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: COMMON_HEADERS})
    }

    try {
      // 防盗链：只拦截带 Referer 且来源主机不在 REFERER_WHITELIST 内的图片请求。
      // /api/random?format=json 只返回元数据，不受影响。
      const imageRequest =
        isRoute(path, '/api/pic') ||
        (isRoute(path, '/api/random') && url.searchParams.get('format') !== 'json')
      if (imageRequest && !isRefererAllowed(request, env)) {
        return withCors(new Response('Forbidden - Hotlinking not allowed', {status: 403}))
      }

      // API routes
      if (isRoute(path, '/api/random')) {
        return withCors(await getRandomImage(request, env))
      }
      if (isRoute(path, '/api/pic')) {
        return withCors(await getImageByPath(request, env, ctx))
      }
      if (isRoute(path, '/api/categories')) {
        return withCors(await getCategories(request, env))
      }
      if (isRoute(path, '/api/health')) {
        return withCors(
          new Response(
            JSON.stringify({
              success: true,
              data: {status: 'ok', timestamp: new Date().toISOString()},
            }),
            {headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}}
          )
        )
      }

      // nico.gif - 404 fallback image.
      // 静态资源默认由 asset server 优先响应，Worker 不会被调用；所以真正的
      // gif 放在 /static/ 下，/nico.gif 这个路径本身没有对应 asset，请求才会
      // 进到这里，由我们人为返回 404 + 图片。
      if (path === '/nico.gif') {
        const asset = await env.ASSETS.fetch(
          new Request(new URL('/static/nico.gif', request.url))
        )
        if (asset.ok) {
          return new Response(asset.body, {
            status: 404,
            headers: {'Content-Type': 'image/gif', 'Cache-Control': 'no-store'},
          })
        }
        return new Response('Not found', {status: 404})
      }

      // Serve static assets (index.html, favicon, etc.)
      return env.ASSETS.fetch(request)
    } catch (err) {
      console.error('Unhandled error', err)
      return withCors(
        new Response(
          JSON.stringify({
            success: false,
            error: {code: 'INTERNAL_ERROR', message: 'Internal server error'},
          }),
          {status: 500, headers: {'Content-Type': 'application/json'}}
        )
      )
    }
  },
} satisfies ExportedHandler<Env>

export interface Env {
  R2: R2Bucket
  ASSETS: Fetcher
  // From Cloudflare Settings > Environment Variables
  REFERER_WHITELIST?: string
  IMAGE_BASE_URL?: string
}
