import type { RefObject } from 'preact'
import { stageNameOf } from './data'
import { blocks, type DayBlock } from './layout'
import { duration, fmtDate, fmtRange, fmtTime } from './time'

/** Countdown only while the festival is closed; during a running day every label shows its date and hours. */
function info(b: DayBlock, now: number) {
  const open = blocks.some((d) => now >= d.opens && now < d.closes)
  if (!open && now < b.opens) return `doors ${fmtTime(b.opens)} · in ${duration(b.opens - now)}`
  return `${fmtDate(b.opens)} · ${fmtRange(b.opens, b.closes)}`
}

const on = (i: number, dayIdx: number) => (i === dayIdx ? 'fade on' : 'fade')

/** Fixed row above the scroller: never moves, not even on overscroll. */
export function DayRow({ dayIdx, now, settled }: { dayIdx: number; now: number; settled: boolean }) {
  return (
    <div class={'band-row1' + (settled ? ' settled' : '')}>
      {blocks.map((b, i) => (
        <div class={on(i, dayIdx)} aria-hidden={i !== dayIdx}>
          <b class="druk">{b.day.label}</b> <span class="muted">· {info(b, now)}</span>
        </div>
      ))}
    </div>
  )
}

/** Sticky row inside the scroller: scrolls horizontally with the columns natively, sticks vertically. */
export function StagesRow({ dayIdx, settled, bandRef }: { dayIdx: number; settled: boolean; bandRef: RefObject<HTMLDivElement> }) {
  return (
    <div class={'band' + (settled ? ' settled' : '')} ref={bandRef}>
      {blocks.map((b, i) => (
        <div class={'stages ' + on(i, dayIdx)} aria-hidden={i !== dayIdx}>
          {b.day.stageIds.map((id) => (
            <span class="druk stage-cell">{stageNameOf(id)}</span>
          ))}
        </div>
      ))}
    </div>
  )
}
