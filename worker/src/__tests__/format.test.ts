import {describe, expect, it} from 'vitest'
import {formatCandidates, negotiateFormat} from '../api/format'

describe('negotiateFormat', () => {
  it('prefers avif when the client accepts it', () => {
    expect(negotiateFormat('image/avif,image/webp,image/*,*/*;q=0.8')).toBe('avif')
  })

  it('falls back to webp', () => {
    expect(negotiateFormat('image/webp,image/*,*/*;q=0.8')).toBe('webp')
  })

  it('defaults to jpeg', () => {
    expect(negotiateFormat('*/*')).toBe('jpeg')
    expect(negotiateFormat('image/png')).toBe('jpeg')
    expect(negotiateFormat(null)).toBe('jpeg')
    expect(negotiateFormat('')).toBe('jpeg')
  })
})

describe('formatCandidates', () => {
  it('tries the negotiated format first', () => {
    expect(formatCandidates('avif')[0]).toBe('avif')
    expect(formatCandidates('webp')[0]).toBe('webp')
    expect(formatCandidates('jpeg')[0]).toBe('jpg')
  })

  it('always includes a jpg fallback', () => {
    expect(formatCandidates('avif')).toContain('jpg')
    expect(formatCandidates('webp')).toContain('jpg')
    expect(formatCandidates('jpeg')).toContain('jpg')
  })
})
