import { describe, expect, it } from 'vitest'
import { countdown, duration, festivalState, fmtDate, fmtRange, fmtTime, parseNow, t } from './time'
import type { Day } from './types'

const days: Day[] = [
  { id: 'thu', label: 'Thursday', date: '2026-09-03', opens: '2026-09-03T20:00:00+02:00', closes: '2026-09-04T00:00:00+02:00', stageIds: ['013'], venue: '013' },
  { id: 'fri', label: 'Friday', date: '2026-09-04', opens: '2026-09-04T12:00:00+02:00', closes: '2026-09-05T00:30:00+02:00', stageIds: [], venue: 'MOB' },
  { id: 'sat', label: 'Saturday', date: '2026-09-05', opens: '2026-09-05T12:00:00+02:00', closes: '2026-09-06T00:30:00+02:00', stageIds: [], venue: 'MOB' },
]

describe('parseNow', () => {
  it('reads Europe/Amsterdam wall time', () => {
    expect(parseNow('2026-09-04T19:40')).toBe(t('2026-09-04T19:40:00+02:00'))
    expect(parseNow('2026-09-04T19:40:30')).toBe(t('2026-09-04T19:40:30+02:00'))
  })
  it('rejects junk', () => {
    expect(parseNow(null)).toBeNull()
    expect(parseNow('tomorrow')).toBeNull()
    expect(parseNow('2026-09-04')).toBeNull()
  })
})

describe('formatting', () => {
  it('formats in Amsterdam time regardless of host zone', () => {
    expect(fmtTime(t('2026-09-04T19:40:00+02:00'))).toBe('19:40')
    expect(fmtTime(t('2026-09-05T00:30:00+02:00'))).toBe('00:30')
    expect(fmtTime(t('2026-09-04T22:00:00Z'))).toBe('00:00')
    expect(fmtDate(t('2026-09-04T12:00:00+02:00'))).toBe('4 Sep')
    expect(fmtRange(t('2026-09-04T12:00:00+02:00'), t('2026-09-05T00:30:00+02:00'))).toBe('12:00 – 00:30')
  })
})

describe('countdown', () => {
  const start = t('2026-09-04T21:30:00+02:00')
  const end = t('2026-09-04T22:30:00+02:00')
  it('phrases', () => {
    expect(countdown(t('2026-09-04T19:40:00+02:00'), start, end)).toBe('in 1 h 50')
    expect(countdown(t('2026-09-04T21:05:00+02:00'), start, end)).toBe('in 25 min')
    expect(countdown(t('2026-09-03T07:30:00+02:00'), start, end)).toBe('in 1 d 14 h')
    expect(countdown(start, start, end)).toBe('on now')
    expect(countdown(end - 1, start, end)).toBe('on now')
    expect(countdown(end, start, end)).toBe('ended')
  })
  it('never says 0 min', () => {
    expect(duration(1000)).toBe('1 min')
    expect(duration(3600000)).toBe('1 h 00')
  })
})

describe('festivalState', () => {
  const at = (iso: string) => festivalState(t(iso), days)
  it('walks the boundaries', () => {
    expect(at('2026-09-01T12:00:00+02:00')).toBe('before')
    expect(at('2026-09-03T19:59:59+02:00')).toBe('before')
    expect(at('2026-09-03T20:00:00+02:00')).toBe('thu')
    expect(at('2026-09-04T03:00:00+02:00')).toBe('thu')
    expect(at('2026-09-04T12:00:00+02:00')).toBe('fri')
    expect(at('2026-09-04T19:40:00+02:00')).toBe('fri')
    expect(at('2026-09-05T00:30:00+02:00')).toBe('night-fri')
    expect(at('2026-09-05T11:59:59+02:00')).toBe('night-fri')
    expect(at('2026-09-05T12:00:00+02:00')).toBe('sat')
    expect(at('2026-09-06T00:30:00+02:00')).toBe('after')
  })
})
