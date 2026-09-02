import { describe, expect, it } from 'vitest'
import { fold, match, normalize, search } from './search'
import type { FestivalSet } from './types'

describe('normalize', () => {
  it('folds case, diacritics and glyphs', () => {
    expect(normalize('Annebel b2b Carré')).toBe('annebel b2b carre')
    expect(normalize('¥ØU$UK€ ¥UK1MAT$U')).toBe('yousuke yuk1matsu')
    expect(normalize('Ræza')).toBe('raeza')
    expect(normalize('ābnamā')).toBe('abnama')
  })
  it('keeps an index map back to the original', () => {
    const f = fold('Ræza')
    expect(f.text).toBe('raeza')
    expect(f.map).toEqual([0, 1, 1, 2, 3])
  })
})

describe('match', () => {
  it('returns original-string ranges', () => {
    expect(match('Eris Drew b2b Objekt', 'obj')).toEqual([14, 17])
    expect(match('Annebel b2b Carré', 'carre')).toEqual([12, 17])
    expect(match('Lena Willikens b2b ¥ØU$UK€ ¥UK1MAT$U', 'yousuke')).toEqual([19, 26])
    expect(match('Ræza', 'ez')).toEqual([1, 3])
    expect(match('Ræza', 'zz')).toBeNull()
    expect(match('Ræza', '')).toBeNull()
  })
})

describe('search', () => {
  const mk = (id: string, title: string, stageId: string): FestivalSet => ({ id, dayId: 'fri', stageId, start: '', end: '', title, note: null, artistSlug: id, tags: [] })
  const sets = [mk('a', 'Eris Drew b2b Objekt', 'forest-rave'), mk('b', 'GiGi FM & Vincent Rang (live AV)', '013'), mk('c', 'Ræza', 'tunnel')]
  const artist = (s: FestivalSet) => (s.id === 'b' ? 'GiGi FM' : s.title)
  const stage = (s: FestivalSet) => ({ 'forest-rave': 'Forest Rave', '013': '013', tunnel: 'Tunnel' })[s.stageId]!

  it('matches title, stage and artist name; empty query yields nothing', () => {
    expect(search('', sets, artist, stage)).toEqual([])
    expect(search('  ', sets, artist, stage)).toEqual([])
    expect(search('Obj', sets, artist, stage)).toEqual([{ set: sets[0], title: [14, 17], stage: null }])
    expect(search('forest', sets, artist, stage)).toEqual([{ set: sets[0], title: null, stage: [0, 6] }])
    expect(search('gigi', sets, artist, stage).map((h) => h.set.id)).toEqual(['b'])
    expect(search('raeza', sets, artist, stage).map((h) => h.set.id)).toEqual(['c'])
  })
})
