/**
 * Pulls the Draaimolen 2026 timetable + artists from the public Sanity API and writes
 * public/data.json (FestivalData), public/img/<slug>.webp portraits and public/icons/*.png.
 * Run: npm run fetch-data [-- --force]   (--force re-downloads existing portraits)
 */
import { mkdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Artist, Day, DayId, FestivalData, FestivalSet, SetTag, Stage } from '../src/types'

const API = 'https://ow8hsen7.api.sanity.io/v2024-01-01/data/query/production?query='
const CDN = 'https://cdn.sanity.io/images/ow8hsen7/production/'
const EVENT = '803ea35a-80a2-428d-8f58-26d4e894080b' // Draaimolen Festival 2026
const OPENING_LINEUP = '4550b91e-949f-4059-9659-d6ba4d743aac' // Opening Concert Lineup
const DATES: Record<string, { id: DayId; date: string }> = {
  Friday: { id: 'fri', date: '2026-09-04' },
  Saturday: { id: 'sat', date: '2026-09-05' },
}
// Opening Concert times only exist in FAQ prose, so they are hard-coded (minutes after 12:00).
const OPENING_SLOTS = [[480, 540], [570, 630], [660, 720]] // 20:00–21:00, 21:30–22:30, 23:00–00:00
const ROOT = path.resolve(import.meta.dirname, '..')
const PUBLIC = path.join(ROOT, 'public')
const FORCE = process.argv.includes('--force')

// ---------- Sanity shapes (only the fields we read) ----------
interface Span { text?: string }
interface Block { _type?: string; children?: Span[]; markDefs?: { _type?: string; href?: string }[] }
interface Cell { content?: Block[] }
export interface Row { title: string; cells: Cell[] }
interface Timetable {
  _updatedAt: string
  displayTitle: string
  table: { rows: Row[] }
  csvImportIssues?: { value: string; artist?: { _ref: string } }[]
}
interface ArtistDoc {
  _id: string
  name: string
  slug: { current: string }
  body?: Block[]
  picture?: { asset?: { _ref: string } }
  artistLinks?: { platform?: string; url?: string }[]
}
interface Lineup { items: { artist: { _ref: string } }[] }

async function query<T>(groq: string): Promise<T> {
  const res = await fetch(API + encodeURIComponent(groq))
  if (!res.ok) throw new Error(`Sanity query failed (${res.status}): ${groq}`)
  return (await res.json()).result
}

// ---------- pure parsing ----------
export interface Run {
  stage: string
  /** column index, 15-min columns from 12:00 */
  start: number
  end: number
  text: string
  slug: string | null
}

function cellText(c: Cell): { text: string; slug: string | null } {
  for (const b of c.content ?? []) {
    const text = (b.children ?? []).map((s) => s.text ?? '').join('').trim()
    const href = b.markDefs?.find((m) => m._type === 'link')?.href ?? ''
    if (text) return { text, slug: href.replace('/artists/', '') || null }
  }
  return { text: '', slug: null }
}

/** Consecutive identical cells in a row form one run. Ported from draaimolen-research/fetch_data.py. */
export function parseGrid(rows: Row[], fix: Record<string, string> = {}): Run[] {
  const runs: Run[] = []
  for (const row of rows) {
    let cur: Run | null = null
    row.cells.forEach((cell, i) => {
      const { text, slug } = cellText(cell)
      if (cur && cur.text === text && cur.slug === slug) {
        cur.end = i + 1
        return
      }
      if (cur) runs.push(cur)
      cur = text ? { stage: row.title, start: i, end: i + 1, text, slug } : null
    })
    if (cur) runs.push(cur)
  }
  for (const r of runs) if (!r.slug) r.slug = fix[r.text] ?? null
  return runs
}

export function parseTags(name: string): SetTag[] {
  const tags: SetTag[] = []
  if (/\(live( av)?\)/i.test(name)) tags.push('live')
  if (/\(hybrid\)/i.test(name)) tags.push('hybrid')
  if (/ b2b /i.test(name)) tags.push('b2b')
  return tags
}

/** "THE NECKS (LIVE) SET 1" → { text: "THE NECKS (LIVE)", note: "Set 1" } */
export function splitNote(text: string): { text: string; note: string | null } {
  const m = text.match(/^(.*?)\s+SET (\d+)$/i)
  return m ? { text: m[1], note: `Set ${m[2]}` } : { text, note: null }
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
const stageId = (title: string) => title.toLowerCase().replace(/\s+/g, '-')

/** minutes after 12:00 on `date` → ISO with explicit +02:00; rolls over to the next date past midnight */
export function iso(date: string, minutesAfterNoon: number): string {
  const ms = Date.parse(`${date}T12:00:00+02:00`) + minutesAfterNoon * 60_000
  return new Date(ms + 2 * 3_600_000).toISOString().slice(0, 19) + '+02:00'
}
const hhmm = (minutesAfterNoon: number) => {
  const m = 12 * 60 + minutesAfterNoon
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`
}

function toSet(dayId: DayId, date: string, stage: string, startMin: number, endMin: number, text: string, artist?: ArtistDoc, note: string | null = null): FestivalSet {
  const title = artist ? artist.name.trim() : titleCase(text)
  return {
    id: `${dayId}-${stage}-${hhmm(startMin)}`,
    dayId,
    stageId: stage,
    start: iso(date, startMin),
    end: iso(date, endMin),
    title,
    note,
    artistSlug: artist?.slug.current ?? null,
    tags: parseTags(title),
  }
}

function bio(blocks: Block[] = []): string[] {
  return blocks
    .filter((b) => b._type === 'block')
    .map((b) => (b.children ?? []).map((s) => s.text ?? '').join('').trim())
    .filter(Boolean)
}

// ---------- images ----------
async function nonEmpty(file: string) {
  return stat(file).then((s) => s.size > 0, () => false)
}

/** Returns w/h aspect, or null when the download failed permanently. */
async function portrait(a: ArtistDoc): Promise<number | null> {
  const ref = a.picture?.asset?._ref
  const m = ref?.match(/^image-([0-9a-f]+)-(\d+)x(\d+)-(\w+)$/)
  if (!m) return null
  const [, hash, w, h, ext] = m
  const aspect = Math.round((Number(w) / Number(h)) * 1000) / 1000
  const out = path.join(PUBLIC, 'img', `${a.slug.current}.webp`)
  if (!FORCE && (await nonEmpty(out))) return aspect
  const url = `${CDN}${hash}-${w}x${h}.${ext}?w=960&q=80&fit=max`
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      await sharp(buf).resize({ width: 480 }).webp({ quality: 78 }).toFile(out)
      return aspect
    } catch (e) {
      console.warn(`portrait ${a.slug.current} attempt ${attempt + 1} failed: ${(e as Error).message}`)
    }
  }
  return null
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

async function icons() {
  const dir = path.join(PUBLIC, 'icons')
  await mkdir(dir, { recursive: true })
  const svg = (r: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#050505"/><circle cx="256" cy="256" r="${r}" fill="#2fd39a"/></svg>`
  const render = (r: number, size: number, file: string) =>
    sharp(Buffer.from(svg(r))).resize(size, size).png().toFile(path.join(dir, file))
  await Promise.all([
    render(0.6 * 256, 192, 'icon-192.png'),
    render(0.6 * 256, 512, 'icon-512.png'),
    render(0.45 * 256, 512, 'icon-512-maskable.png'),
    render(0.6 * 256, 180, 'apple-touch-icon.png'),
  ])
}

// ---------- validation ----------
function validate(data: FestivalData) {
  const fail = (msg: string) => { throw new Error(`data.json validation failed: ${msg}`) }
  if (data.sets.length !== 89) fail(`expected 89 sets, got ${data.sets.length}`)
  for (const s of data.sets) {
    if (s.artistSlug && !data.artists[s.artistSlug]) fail(`set ${s.id} references unknown artist ${s.artistSlug}`)
    if (!(s.start < s.end)) fail(`set ${s.id} start ${s.start} is not before end ${s.end}`)
  }
  const byLane = new Map<string, FestivalSet[]>()
  for (const s of data.sets) byLane.set(`${s.dayId}/${s.stageId}`, [...(byLane.get(`${s.dayId}/${s.stageId}`) ?? []), s])
  for (const [lane, sets] of byLane) {
    sets.sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < sets.length; i++)
      if (sets[i].start < sets[i - 1].end) fail(`overlap on ${lane}: ${sets[i - 1].id} and ${sets[i].id}`)
  }
  for (const d of data.days) {
    const fromSets = new Set(data.sets.filter((s) => s.dayId === d.id).map((s) => s.stageId))
    if (fromSets.size !== d.stageIds.length || d.stageIds.some((id) => !fromSets.has(id))) fail(`day ${d.id} stageIds do not match its sets`)
  }
}

// ---------- main ----------
async function main() {
  const [artistDocs, timetables, lineup] = await Promise.all([
    query<ArtistDoc[]>('*[_type=="artist"]'),
    query<Timetable[]>(`*[_type=="timetable" && syncedEventId=="${EVENT}"]`),
    query<Lineup>(`*[_type=="lineup" && _id=="${OPENING_LINEUP}"][0]`),
  ])
  const byId = new Map(artistDocs.map((a) => [a._id, a]))
  const bySlug = new Map(artistDocs.map((a) => [a.slug.current, a]))
  if (timetables.length !== 2) throw new Error(`expected 2 timetable docs, got ${timetables.length}`)

  const stages: Stage[] = [{ id: '013', name: '013' }]
  const sets: FestivalSet[] = lineup.items.map((item, i) => {
    const a = byId.get(item.artist._ref)
    if (!a) throw new Error(`opening concert artist ${item.artist._ref} not found`)
    return toSet('thu', '2026-09-03', '013', OPENING_SLOTS[i][0], OPENING_SLOTS[i][1], a.name, a)
  })

  for (const tt of timetables.sort((a, b) => DATES[a.displayTitle].id.localeCompare(DATES[b.displayTitle].id))) {
    const { id: dayId, date } = DATES[tt.displayTitle]
    const fix: Record<string, string> = {}
    for (const i of tt.csvImportIssues ?? []) {
      const slug = i.artist && byId.get(i.artist._ref)?.slug.current
      if (slug) fix[i.value] = slug
    }
    for (const run of parseGrid(tt.table.rows, fix)) {
      const sid = stageId(run.stage)
      if (!stages.some((s) => s.id === sid)) stages.push({ id: sid, name: titleCase(run.stage) })
      const artist = run.slug ? bySlug.get(run.slug) : undefined
      if (run.slug && !artist) console.warn(`${dayId}: slug ${run.slug} has no artist doc ("${run.text}")`)
      const { text, note } = splitNote(run.text)
      sets.push(toSet(dayId, date, sid, run.start * 15, run.end * 15, text, artist, note))
    }
  }
  // grid stages first (row order), 013 last, matching the fixture
  stages.push(stages.shift()!)

  const dayOrder: DayId[] = ['thu', 'fri', 'sat']
  sets.sort((a, b) => dayOrder.indexOf(a.dayId) - dayOrder.indexOf(b.dayId) || a.start.localeCompare(b.start) || a.stageId.localeCompare(b.stageId))

  const base: Omit<Day, 'closes' | 'stageIds'>[] = [
    { id: 'thu', label: 'Thursday', date: '2026-09-03', opens: iso('2026-09-03', 480), venue: '013 Poppodium' },
    { id: 'fri', label: 'Friday', date: '2026-09-04', opens: iso('2026-09-04', 0), venue: 'MOB Complex' },
    { id: 'sat', label: 'Saturday', date: '2026-09-05', opens: iso('2026-09-05', 0), venue: 'MOB Complex' },
  ]
  const days: Day[] = base.map((d) => {
    const own = sets.filter((s) => s.dayId === d.id)
    return { ...d, closes: own.map((s) => s.end).sort().at(-1)!, stageIds: stages.map((s) => s.id).filter((id) => own.some((s) => s.stageId === id)) }
  })

  const used = [...new Set(sets.map((s) => s.artistSlug).filter((s): s is string => !!s))].map((s) => bySlug.get(s)!)
  await mkdir(path.join(PUBLIC, 'img'), { recursive: true })
  const aspects = await pool(used, 6, portrait)
  const artists: Record<string, Artist> = {}
  used.forEach((a, i) => {
    const slug = a.slug.current
    if (aspects[i] === null) console.warn(`no portrait for ${slug}`)
    artists[slug] = {
      slug,
      name: a.name.trim(),
      bio: bio(a.body),
      image: aspects[i] === null ? null : `/img/${slug}.webp`,
      imageAspect: aspects[i],
      soundcloud: [...new Set((a.artistLinks ?? []).filter((l) => l.platform === 'soundcloud' && l.url?.trim()).map((l) => l.url!.trim()))],
    }
  })

  const data: FestivalData = {
    version: timetables.map((t) => t._updatedAt).sort().at(-1)!,
    generatedAt: new Date().toISOString(),
    timezone: 'Europe/Amsterdam',
    days,
    stages,
    sets,
    artists,
  }
  validate(data)
  await writeFile(path.join(PUBLIC, 'data.json'), JSON.stringify(data, null, 1) + '\n')
  await icons()
  console.log(`wrote data.json: ${sets.length} sets, ${used.length} artists, ${aspects.filter((a) => a !== null).length} portraits, version ${data.version}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
