/**
 * 边缘缓存助手（Cache API）。
 *
 * Worker 生成的响应默认不进入 Cloudflare 边缘缓存；
 * 通过 caches.default 手动读写，为 /api/pic 等“同一 URL 恒定内容”的资源
 * 提供边缘缓存（30d）。注意：/api/random 是设计上的“每次随机”，不缓存。
 */

export interface WaitUntilCtx {
  waitUntil(promise: Promise<unknown>): void;
}

export async function withEdgeCache(
  ctx: WaitUntilCtx,
  cacheKeyUrl: string,
  ttlSeconds: number,
  produce: () => Promise<Response>,
  notFoundTtlSeconds = 0
): Promise<Response> {
  const cache = caches.default;
  const key = new Request(cacheKeyUrl, { method: "GET" });

  const hit = await cache.match(key);
  if (hit) {
    const headers = new Headers(hit.headers);
    headers.set("X-Edge-Cache", "HIT");
    return new Response(hit.body, { status: hit.status, headers });
  }

  const resp = await produce();
  const isNotFound = resp.status === 404;
  const cacheable = resp.status === 200 || (isNotFound && notFoundTtlSeconds > 0);
  if (!cacheable || !resp.body) return resp;

  const headers = new Headers(resp.headers);
  headers.set("Cache-Control", `public, max-age=${isNotFound ? notFoundTtlSeconds : ttlSeconds}`);
  const stored = new Response(resp.body, { status: resp.status, headers });
  ctx.waitUntil(cache.put(key, stored.clone()));

  const outHeaders = new Headers(stored.headers);
  outHeaders.set("X-Edge-Cache", "MISS");
  return new Response(stored.body, { status: resp.status, headers: outHeaders });
}
