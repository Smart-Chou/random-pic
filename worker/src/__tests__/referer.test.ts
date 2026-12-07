import {describe, expect, it} from 'vitest'
import type {Env} from '../index'
import {isRefererAllowed} from '../api/referer'

function env(whitelist?: string): Env {
  return {REFERER_WHITELIST: whitelist} as unknown as Env
}

function request(referer?: string): Request {
  const headers = referer ? {Referer: referer} : undefined
  return new Request('https://api.example.com/api/pic/meitu/anime/1-deadbeef', {headers})
}

describe('isRefererAllowed', () => {
  it('allows everything when the whitelist is unset or empty', () => {
    expect(isRefererAllowed(request('https://evil.com/page'), env())).toBe(true)
    expect(isRefererAllowed(request('https://evil.com/page'), env(''))).toBe(true)
    expect(isRefererAllowed(request('https://evil.com/page'), env(' , '))).toBe(true)
  })

  it('allows requests without a Referer', () => {
    expect(isRefererAllowed(request(), env('example.com'))).toBe(true)
  })

  it('blocks foreign referers', () => {
    expect(isRefererAllowed(request('https://evil.com/page'), env('example.com'))).toBe(false)
    expect(isRefererAllowed(request('https://notexample.com/page'), env('example.com'))).toBe(
      false
    )
    expect(isRefererAllowed(request('https://example.com.evil.com/page'), env('example.com'))).toBe(
      false
    )
  })

  it('allows exact and subdomain referers', () => {
    expect(isRefererAllowed(request('https://example.com/page'), env('example.com'))).toBe(true)
    expect(isRefererAllowed(request('https://www.example.com/page'), env('example.com'))).toBe(true)
    expect(isRefererAllowed(request('http://localhost:3000/page'), env('example.com,localhost'))).toBe(
      true
    )
  })

  it('is case-insensitive', () => {
    expect(isRefererAllowed(request('https://EXAMPLE.com/page'), env('Example.COM'))).toBe(true)
  })

  it('rejects an unparsable Referer', () => {
    expect(isRefererAllowed(request('not a url'), env('example.com'))).toBe(false)
  })
})
