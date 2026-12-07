/**
 * 根据 Accept 头协商图片格式。
 * 返回值同时用作 /api/pic 的边缘缓存 key，避免不同格式互相污染。
 */

export type NegotiatedFormat = 'avif' | 'webp' | 'jpeg'

/** 每个格式族的探测顺序：优先客户端能接受的格式，再逐级回退。 */
const CANDIDATES: Record<NegotiatedFormat, readonly string[]> = {
  avif: ['avif', 'webp', 'jpg', 'png', 'jpeg'],
  webp: ['webp', 'jpg', 'png', 'jpeg'],
  jpeg: ['jpg', 'png', 'jpeg', 'webp'],
}

export function negotiateFormat(accept: string | null): NegotiatedFormat {
  if (accept?.includes('image/avif')) return 'avif'
  if (accept?.includes('image/webp')) return 'webp'
  return 'jpeg'
}

export function formatCandidates(format: NegotiatedFormat): readonly string[] {
  return CANDIDATES[format]
}
