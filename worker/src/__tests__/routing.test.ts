import {describe, expect, it} from 'vitest'
import {isRoute} from '../index'

describe('isRoute', () => {
  it('matches the exact path', () => {
    expect(isRoute('/api/random', '/api/random')).toBe(true)
    expect(isRoute('/api/pic', '/api/pic')).toBe(true)
  })

  it('matches nested paths', () => {
    expect(isRoute('/api/pic/meitu/anime/1-deadbeef', '/api/pic')).toBe(true)
    expect(isRoute('/api/random/', '/api/random')).toBe(true)
  })

  it('does not match lookalike prefixes', () => {
    expect(isRoute('/api/randomxyz', '/api/random')).toBe(false)
    expect(isRoute('/api/pictures', '/api/pic')).toBe(false)
    expect(isRoute('/api/categories2', '/api/categories')).toBe(false)
  })
})
