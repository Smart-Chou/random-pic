import {afterEach, describe, expect, it, vi} from 'vitest'
import type {Image} from '../data'
import {selectWeighted} from '../api/random'

function image(id: number, weight: number): Image {
  return {
    id,
    name: String(id),
    hash: 'deadbeef',
    url: `/meitu/anime/${id}-deadbeef`,
    category: 'anime',
    enabled: true,
    weight,
    tags: [],
  }
}

describe('selectWeighted', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns undefined for an empty list', () => {
    expect(selectWeighted([])).toBeUndefined()
  })

  it('returns the only candidate', () => {
    const only = image(1, 1)
    expect(selectWeighted([only])).toBe(only)
  })

  it('picks the first candidate when Math.random() is 0', () => {
    const light = image(1, 1)
    const heavy = image(2, 3)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(selectWeighted([light, heavy])).toBe(light)
  })

  it('picks the last candidate when Math.random() is near 1', () => {
    const light = image(1, 1)
    const heavy = image(2, 3)
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    expect(selectWeighted([light, heavy])).toBe(heavy)
  })

  it('respects cumulative weights', () => {
    const first = image(1, 1)
    const second = image(2, 1)
    vi.spyOn(Math, 'random').mockReturnValue(0.75)
    expect(selectWeighted([first, second])).toBe(second)
  })
})
