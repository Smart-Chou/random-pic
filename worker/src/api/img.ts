import type { Env } from '../index'
import { withEdgeCache, type WaitUntilCtx } from './cache'
import { formatCandidates, negotiateFormat, type NegotiatedFormat } from './format'

/**
 * /api/pic 只能代理图片目录下的对象。
 * R2 桶是与其他项目共用的（blog-all），不加限制会暴露桶内任意 key。
 */
const ALLOWED_KEY_PREFIXES = ['meitu/', 'travel/']

/** 缺失图片的负缓存时间，避免坏链/探测持续打 R2。 */
const NOT_FOUND_TTL_SECONDS = 60

/**
 * /api/pic/<path>：同一路径 + 同一协商格式 → 内容恒定，走边缘缓存（30d）。
 * 缓存 key 纳入协商格式（avif/webp/jpeg），避免不同 Accept 互相污染。
 */
export async function getImageByPath(
  request: Request,
  env: Env,
  ctx: WaitUntilCtx
): Promise<Response> {
  const url = new URL(request.url)
  const format = negotiateFormat(request.headers.get('Accept'))
  return withEdgeCache(
    ctx,
    `${url.origin}${url.pathname}?fmt=${format}`,
    2592000,
    () => produceImage(request, env, format),
    NOT_FOUND_TTL_SECONDS
  )
}

async function produceImage(
  request: Request,
  env: Env,
  format: NegotiatedFormat
): Promise<Response> {
  const url = new URL(request.url)
  const pathname = url.pathname

  // Parse: /api/pic/meitu/landscape/xxx or /api/pic/meitu/landscape/xxx.webp
  const imagePath = pathname.replace(/^\/api\/pic/, '')

  if (!imagePath || imagePath === '/') {
    return new Response('Not found', { status: 404 })
  }

  // Get base path (without extension)
  const basePath = imagePath.replace(/^\//, '').replace(/\.(jpg|webp|avif|png|jpeg)$/i, '')

  if (!ALLOWED_KEY_PREFIXES.some((prefix) => basePath.startsWith(prefix))) {
    return new Response('Not found', { status: 404 })
  }

  let r2Object = null
  for (const ext of formatCandidates(format)) {
    r2Object = await env.R2.get(`${basePath}.${ext}`)
    if (r2Object) break
  }

  if (!r2Object) {
    return new Response('Image not found', { status: 404 })
  }

  const contentType = r2Object.httpMetadata?.contentType || 'image/jpeg'
  const headers = new Headers()
  headers.set('Content-Type', contentType)
  headers.set('Cache-Control', 'public, max-age=2592000')
  headers.set('Vary', 'Accept')

  return new Response(r2Object.body, { status: 200, headers })
}
