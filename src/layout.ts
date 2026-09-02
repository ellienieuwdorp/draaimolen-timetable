import { days, sets } from './data'
import { t } from './time'
import type { Day, FestivalSet } from './types'

export const PX_PER_MIN = 72 / 60
/** The gap between the last set of one day and the first of the next: the separator lives here. */
export const SEP_H = 96
export const COLS = 6

export interface DayBlock {
  day: Day
  opens: number
  closes: number
  top: number
  height: number
}

let y = 0
export const blocks: DayBlock[] = days.map((day, i) => {
  if (i) y += SEP_H
  const opens = t(day.opens)
  const closes = t(day.closes)
  const b = { day, opens, closes, top: y, height: ((closes - opens) / 60000) * PX_PER_MIN }
  y += b.height
  return b
})
export const totalHeight = y

export interface Placed {
  set: FestivalSet
  col: number
  top: number
  height: number
}

export const placed: Placed[] = sets.map((set) => {
  const b = blocks.find((b) => b.day.id === set.dayId)!
  return {
    set,
    col: b.day.stageIds.indexOf(set.stageId),
    top: b.top + ((t(set.start) - b.opens) / 60000) * PX_PER_MIN,
    height: ((t(set.end) - t(set.start)) / 60000) * PX_PER_MIN,
  }
})

/** Vertical position of a moment inside the grid, or null when it falls outside every day's hours. */
export function yOf(ms: number): number | null {
  const b = blocks.find((b) => ms >= b.opens && ms <= b.closes)
  return b ? b.top + ((ms - b.opens) / 60000) * PX_PER_MIN : null
}
