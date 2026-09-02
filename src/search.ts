import type { FestivalSet } from './types'

const GLYPHS: Record<string, string> = { '¥': 'y', '$': 's', '€': 'e', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'ł': 'l', 'đ': 'd' }

/** Lowercase, strip diacritics, map $€¥ø-style glyphs. Returns the text plus a map from folded index → original index. */
export function fold(text: string) {
  let out = ''
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i].toLowerCase()
    const f = (GLYPHS[ch] ?? ch).normalize('NFD').replace(/[̀-ͯ]/g, '')
    for (const c of f) {
      out += c
      map.push(i)
    }
  }
  return { text: out, map }
}

export const normalize = (s: string) => fold(s).text

/** [start, end) in the original string of the first match, or null. Query is already folded. */
export function match(text: string, q: string): [number, number] | null {
  if (!q) return null
  const f = fold(text)
  const i = f.text.indexOf(q)
  return i < 0 ? null : [f.map[i], f.map[i + q.length - 1] + 1]
}

export interface Hit {
  set: FestivalSet
  /** highlight range in the title, when the title matched */
  title: [number, number] | null
  /** highlight range in the stage name, when the stage matched */
  stage: [number, number] | null
}

export function search(query: string, sets: FestivalSet[], artistName: (s: FestivalSet) => string, stageName: (s: FestivalSet) => string): Hit[] {
  const q = normalize(query.trim())
  if (!q) return []
  const hits: Hit[] = []
  for (const set of sets) {
    const title = match(set.title, q)
    const stage = title ? null : match(stageName(set), q)
    if (title || stage || match(artistName(set), q)) hits.push({ set, title, stage })
  }
  return hits
}
