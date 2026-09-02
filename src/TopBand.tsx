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

export function TopBand({ dayIdx, now, bandRef, trackRef }: { dayIdx: number; now: number; bandRef: RefObject<HTMLElement>; trackRef: RefObject<HTMLDivElement> }) {
  const on = (i: number) => (i === dayIdx ? 'fade on' : 'fade')
  return (
    <header class="band" ref={bandRef}>
      <div class="band-row1">
        {blocks.map((b, i) => (
          <div class={on(i)} aria-hidden={i !== dayIdx}>
            <b class="druk">{b.day.label}</b> <span class="muted">· {info(b, now)}</span>
          </div>
        ))}
      </div>
      <div class="band-row2">
        <div class="band-gutter" />
        <div class="stages-viewport">
          <div class="stages-track" ref={trackRef}>
            {blocks.map((b, i) => (
              <div class={'stages ' + on(i)} aria-hidden={i !== dayIdx}>
                {b.day.stageIds.map((id) => (
                  <span class="druk stage-cell">{stageNameOf(id)}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}
