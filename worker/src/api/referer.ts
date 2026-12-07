import type { Env } from '../index'

/**
 * REFERER_WHITELIST：逗号分隔的主机名（如 `example.com,localhost`）。
 * 未配置时不做任何限制。
 * 语义：只拦截「带 Referer 但来源主机不在名单内」的请求；
 * 没有 Referer（curl、直接从地址栏打开、隐私模式）一律放行。
 */
export function isRefererAllowed(request: Request, env: Env): boolean {
  const whitelist = (env.REFERER_WHITELIST ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)

  if (whitelist.length === 0) return true

  const referer = request.headers.get('Referer')
  if (!referer) return true

  let hostname: string
  try {
    hostname = new URL(referer).hostname.toLowerCase()
  } catch {
    return false
  }

  return whitelist.some((entry) => hostname === entry || hostname.endsWith(`.${entry}`))
}
