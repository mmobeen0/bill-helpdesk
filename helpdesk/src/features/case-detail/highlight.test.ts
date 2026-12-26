import { describe, expect, it } from 'vitest'
import { blocksForSpans, segmentBlock } from './highlight'

const chars = Array.from('Total 😀 due 1649 today')

describe('segmentBlock', () => {
  it('marks cited runs using code point offsets', () => {
    const start = chars.indexOf('1')
    const segments = segmentBlock(chars, { start: 0, end: chars.length }, [
      { start, end: start + 4 },
    ])
    expect(segments).toEqual([
      { text: 'Total 😀 due ', cited: false },
      { text: '1649', cited: true },
      { text: ' today', cited: false },
    ])
  })

  it('clips overlapping spans to the block without repeating text', () => {
    const segments = segmentBlock(chars, { start: 6, end: 11 }, [
      { start: 0, end: 9 },
      { start: 7, end: 30 },
    ])
    expect(segments.map((part) => part.text).join('')).toBe('😀 due')
    expect(segments.every((part) => part.cited)).toBe(true)
  })
})

describe('blocksForSpans', () => {
  it('returns every block a span touches', () => {
    const block = { page: 1, label: 'text', bbox: null }
    const blocks = [
      { ...block, start: 0, end: 5 },
      { ...block, start: 7, end: 12 },
      { ...block, start: 14, end: 20 },
    ]
    expect(blocksForSpans(blocks, [{ start: 4, end: 8 }])).toEqual([0, 1])
  })
})
