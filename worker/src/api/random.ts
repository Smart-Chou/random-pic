import type { Env } from '../index'
import { images, type Image } from '../data'
import { formatCandidates, negotiateFormat } from './format'

export function selectWeighted(items: Image[]): Image | undefined {
  if (items.length === 0) return undefined
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0)
  let random = Math.random() * totalWeight
  for (const item of items) {
    random -= item.weight
    if (random <= 0) return item
  }
  return items[items.length - 1]
}

function errorResponse(code: string, message: string, status = 404): Response {
  return new Response(
    JSON.stringify({ success: false, error: { code, message } }),
    { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  )
}

export async function getRandomImage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const searchParams = url.searchParams
  const category = searchParams.get('category') ?? undefined
  const format = searchParams.get('format')

  const enabledImages = images.filter((img) => img.enabled)

  if (category) {
    const categories = new Set(enabledImages.map((img) => img.category))
    if (!categories.has(category)) {
      return errorResponse('CATEGORY_NOT_FOUND', `Category '${category}' not found`)
    }
  }

  let filtered = enabledImages
  if (category) {
    filtered = enabledImages.filter((img) => img.category === category)
  }

  if (filtered.length === 0) {
    return errorResponse('NO_IMAGES', 'No images available')
  }

  const image = selectWeighted(filtered)
  if (!image) {
    return errorResponse('NO_IMAGE', 'Failed to select image', 500)
  }

  if (format === 'json') {
    return new Response(
      JSON.stringify({
        success: true,
        data: { id: image.id, url: `/api/pic${image.url}`, category: image.category, tags: image.tags },
      }),
      { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    )
  }

  let imageUrl = image.url
  if (!imageUrl.startsWith('http')) {
    const baseUrl = env.IMAGE_BASE_URL || ''
    imageUrl = baseUrl ? `${baseUrl}${imageUrl}` : imageUrl
  }

  const formats = formatCandidates(negotiateFormat(request.headers.get('Accept')))

  let r2Object = null
  for (const ext of formats) {
    r2Object = await env.R2.get(`${image.url.slice(1)}.${ext}`)
    if (r2Object) break
  }

  if (!r2Object) {
    // IMAGE_BASE_URL 若指向 Worker 自己，回源会绕回本服务形成 404 循环
    if (new URL(imageUrl, request.url).origin === url.origin) {
      return new Response('Image not found', { status: 404 })
    }

    try {
      const response = await fetch(imageUrl, {signal: AbortSignal.timeout(5000)})
      if (!response.ok) {
        return new Response('Image not found', { status: 404 })
      }
      const headers = new Headers()
      const contentType = response.headers.get('content-type')
      if (contentType) headers.set('Content-Type', contentType)
      // /api/random 的 URL 恒定，每次请求都应返回新图，不能被浏览器或边缘缓存。
      headers.set('Cache-Control', 'no-store')
      headers.set('Vary', 'Accept')
      return new Response(response.body, { status: 200, headers })
    } catch {
      return new Response('Image not found', { status: 404 })
    }
  }

  const contentType = r2Object.httpMetadata?.contentType || `image/${formats[0]}`
  const headers = new Headers()
  headers.set('Content-Type', contentType)
  // /api/random 的 URL 恒定，每次请求都应返回新图，不能被浏览器或边缘缓存。
  headers.set('Cache-Control', 'no-store')
  headers.set('Vary', 'Accept')
  return new Response(r2Object.body, { status: 200, headers })
}
