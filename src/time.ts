import type { Day } from './types'

export type FestivalState = 'before' | 'thu' | 'fri' | 'night-fri' | 'sat' | 'after'

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Amsterdam',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function parts(ms: number) {
  const p: Record<string, string> = {}
  for (const { type, value } of fmt.formatToParts(ms)) p[type] = value
  return p
}

export const t = (iso: string) => Date.parse(iso)

/** "19:40" */
export function fmtTime(ms: number) {
  const p = parts(ms)
  return `${p.hour}:${p.minute}`
}
/** "4 Sep" */
export function fmtDate(ms: number) {
  const p = parts(ms)
  return `${p.day} ${p.month}`
}
/** "12:00 – 00:30" */
export const fmtRange = (start: number, end: number) => `${fmtTime(start)} – ${fmtTime(end)}`

/** `?now=2026-09-04T19:40` (Europe/Amsterdam) → epoch ms, or null when absent/malformed. */
export function parseNow(v: string | null): number | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return null
  // Assumes CEST (+02:00), the festival's offset; a winter date would be an hour off.
  const ms = Date.parse((v.length === 16 ? v + ':00' : v) + '+02:00')
  return Number.isNaN(ms) ? null : ms
}

const frozen = typeof location === 'undefined' ? null : parseNow(new URLSearchParams(location.search).get('now'))
export const getNow = () => frozen ?? Date.now()

/** "1 h 50", "1 d 14 h", "25 min" */
export function duration(ms: number) {
  const m = Math.max(1, Math.ceil(ms / 60000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = m % 60
  if (d) return `${d} d ${h} h`
  if (h) return `${h} h ${String(mm).padStart(2, '0')}`
  return `${mm} min`
}

/** "in 1 h 50" | "on now" | "ended" */
export function countdown(nowMs: number, start: number, end: number) {
  if (nowMs >= end) return 'ended'
  if (nowMs >= start) return 'on now'
  return 'in ' + duration(start - nowMs)
}

export function festivalState(nowMs: number, days: Day[]): FestivalState {
  const at = (id: string, k: 'opens' | 'closes') => t(days.find((d) => d.id === id)![k])
  if (nowMs < at('thu', 'opens')) return 'before'
  if (nowMs < at('fri', 'opens')) return 'thu'
  if (nowMs < at('fri', 'closes')) return 'fri'
  if (nowMs < at('sat', 'opens')) return 'night-fri'
  if (nowMs < at('sat', 'closes')) return 'sat'
  return 'after'
}
