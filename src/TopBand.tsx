import type { RefObject } from 'preact'
import { stageNameOf } from './data'
import { blocks, type DayBlock } from './layout'
import { fmtDate, fmtRange } from './time'

const info = (b: DayBlock) => `${fmtDate(b.opens)} · ${fmtRange(b.opens, b.closes)}`

const on = (i: number, dayIdx: number) => (i === dayIdx ? 'fade on' : 'fade')

/** Fixed row above the scroller: never moves, not even on overscroll. */
export function DayRow({ dayIdx, settled }: { dayIdx: number; settled: boolean }) {
  return (
    <div class={'band-row1' + (settled ? ' settled' : '')}>
      {blocks.map((b, i) => (
        <div class={on(i, dayIdx)} aria-hidden={i !== dayIdx}>
          <b class="druk">{b.day.label}</b> <span class="muted">· {info(b)}</span>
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
