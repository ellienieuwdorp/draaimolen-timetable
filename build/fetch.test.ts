import { describe, expect, it } from 'vitest'
import { iso, parseGrid, parseTags, splitNote, type Row } from './fetch'

const cell = (text: string, slug?: string) => ({
  content: [
    {
      _type: 'block',
      children: [{ text }],
      markDefs: slug ? [{ _type: 'link', href: `/artists/${slug}` }] : [],
    },
  ],
})

describe('parseGrid', () => {
  it('merges consecutive identical cells into runs and resolves import fixes', () => {
    const rows: Row[] = [
      { title: 'STROBE', cells: [cell('LOLA EDO', 'lola-edo'), cell('LOLA EDO', 'lola-edo'), cell('FAUSTIN')] },
      { title: 'MOON', cells: [cell(''), cell('MMM'), cell('')] },
    ]
    expect(parseGrid(rows, { MMM: 'mmm-errorsmith-and-fiedel' })).toEqual([
      { stage: 'STROBE', start: 0, end: 2, text: 'LOLA EDO', slug: 'lola-edo' },
      { stage: 'STROBE', start: 2, end: 3, text: 'FAUSTIN', slug: null },
      { stage: 'MOON', start: 1, end: 2, text: 'MMM', slug: 'mmm-errorsmith-and-fiedel' },
    ])
  })
})

describe('parseTags', () => {
  it('detects live, hybrid and b2b', () => {
    expect(parseTags('The Necks (live)')).toEqual(['live'])
    expect(parseTags('GiGi FM & Vincent Rang (live AV)')).toEqual(['live'])
    expect(parseTags('ojoo (hybrid)')).toEqual(['hybrid'])
    expect(parseTags('Darwin B2B Mama Snake')).toEqual(['b2b'])
    expect(parseTags('Lola Edo')).toEqual([])
  })
})

it('splitNote and iso', () => {
  expect(splitNote('THE NECKS (LIVE) SET 1')).toEqual({ text: 'THE NECKS (LIVE)', note: 'Set 1' })
  expect(splitNote('LOLA EDO')).toEqual({ text: 'LOLA EDO', note: null })
  expect(iso('2026-09-04', 0)).toBe('2026-09-04T12:00:00+02:00')
  expect(iso('2026-09-04', 750)).toBe('2026-09-05T00:30:00+02:00')
})
