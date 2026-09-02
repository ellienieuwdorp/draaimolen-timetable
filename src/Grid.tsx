import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { MutableRef } from 'preact/hooks'
import { blocks, COLS, placed, PX_PER_MIN, SEP_H, totalHeight, yOf, type Placed } from './layout'
import { fmtDate, fmtRange, fmtTime, getNow, t } from './time'
import { DayRow, StagesRow } from './TopBand'

const SCROLL_KEY = 'draaimolen:scroll'

/**
 * Shrink a long name (11 → 8px) until the block holds it and no word is split. Last resorts, in order of what the
 * block loses: the time line (the gutter has the hours), the tag's own line (it moves inline before the name), the
 * tag altogether (the sheet has it), then splitting a word.
 */
function fit(el: HTMLElement) {
  const name = el.querySelector<HTMLElement>('.name')!
  const time = el.querySelector<HTMLElement>('.time')
  const tag = el.querySelector<HTMLElement>('.tag')
  name.style.fontSize = ''
  name.style.overflowWrap = ''
  if (time) time.hidden = false
  if (tag) {
    tag.hidden = false
    tag.classList.remove('inline')
  }
  const fits = () => el.scrollHeight <= el.clientHeight && name.scrollWidth <= name.clientWidth
  for (let px = 11; !fits() && px > 8; ) name.style.fontSize = `${--px}px`
  if (time && !fits()) time.hidden = true
  if (tag && !fits()) tag.classList.add('inline')
  if (tag && !fits()) tag.hidden = true
  if (name.scrollWidth > name.clientWidth) name.style.overflowWrap = 'anywhere'
}
// ponytail: ~90 blocks × up to 4 synchronous layouts, once at boot, once when Druk Wide lands, once per resize.
const fitAll = () => document.querySelectorAll<HTMLElement>('.set').forEach(fit)

function SetBlock({ p, now, starred, onOpen }: { p: Placed; now: number; starred: boolean; onOpen: (id: string) => void }) {
  const { set, top, height } = p
  const start = t(set.start)
  const end = t(set.end)
  const cls = ['set frost', starred && 'starred', now >= end && 'past', now >= start && now < end && 'live'].filter(Boolean).join(' ')
  const tag = set.tags.find((x) => x === 'live' || x === 'hybrid')
  // The tag line already says live/hybrid; repeating "(live)" in the name costs a whole line in a 60-minute block.
  const name = tag ? set.title.replace(/\s*\((live|hybrid)[^)]*\)/i, '') : set.title
  return (
    <button class={cls} style={{ top: top + 1, height: height - 2 }} onClick={() => onOpen(set.id)} data-id={set.id}>
      <span class="druk name">
        {tag && <span class="tag">{tag}</span>}
        {name}
        {set.note && <span class="muted"> · {set.note}</span>}
      </span>
      {height >= 40 && <span class="time muted">{fmtRange(start, end)}</span>}
    </button>
  )
}

/** Room after the last set: enough for the now-line to sit one third down during the last hour, otherwise just dock clearance. */
function padBottom(ms: number) {
  const y = yOf(ms)
  const room = y == null ? '0px' : `calc(67vh - ${totalHeight - y}px)`
  return `max(calc(80px + env(safe-area-inset-bottom)), ${room})`
}

export function Grid({ now, starred, filter, onOpen, onDayChange, scrollToDay }: { now: number; starred: string[]; filter: boolean; onOpen: (id: string) => void; onDayChange: (i: number) => void; scrollToDay: MutableRef<(i: number) => void> }) {
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const cols = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  // -1 = no label until the first scroll position is known; a default of 0 flashed "Thursday" on every open.
  const [dayIdx, setDayIdx] = useState(-1)
  const [settled, setSettled] = useState(false)
  const nowY = yOf(now)
  // While a day-switch scroll is in flight the switch already shows the destination; the days passed on the way stay
  // out of it (the header label still flips through them).
  const busy = useRef(false)
  useEffect(() => {
    if (dayIdx >= 0 && !busy.current) onDayChange(dayIdx)
  }, [dayIdx])

  // Viewport y of the bottom edge of the opaque part of the band (its transparent fade tail is the padding-bottom).
  const opaqueBottom = () => band.current!.getBoundingClientRect().bottom - parseFloat(getComputedStyle(band.current!).paddingBottom)
  const sentinels = () => [...cols.current!.querySelectorAll<HTMLElement>('.sentinel')]
  // Day label = number of separator headings that have slid under the opaque band.
  const seedDay = () => setDayIdx(sentinels().filter((el) => el.getBoundingClientRect().top < opaqueBottom()).length)
  // The observer only says "something crossed"; the label is always re-measured, because an entry's recorded state can
  // predate a scrollTo() that happened in the same frame.
  const observe = () => {
    const sc = scroller.current!
    const inset = opaqueBottom() - sc.getBoundingClientRect().top
    const io = new IntersectionObserver(seedDay, { root: sc, rootMargin: `-${inset}px 0px 0px 0px` })
    sentinels().forEach((el) => io.observe(el))
    return io
  }

  // Initial position, session restore, re-centre on now after a long time hidden. Layout effect: scroll before first paint.
  useLayoutEffect(() => {
    const sc = scroller.current!
    // grid y → scroller scrollTop
    const scY = (gridY: number) => cols.current!.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop + gridY
    const scrollToNow = () => {
      const n = getNow()
      const y = yOf(n)
      if (y == null) return false
      body.current!.style.setProperty('--pad-bottom', padBottom(n)) // the `now` prop can be minutes stale right after a long time hidden
      sc.scrollTop = scY(y) - (innerHeight / 3 - sc.getBoundingClientRect().top) // one third down the viewport, not the scroller
      return true
    }
    const initial = () => {
      if (scrollToNow()) return
      const n = getNow()
      const [, fri, sat] = blocks
      const bandH = band.current!.offsetHeight
      if (n < fri.opens) sc.scrollTop = scY(fri.top) - bandH
      else if (n < sat.opens - 8 * 3600e3) sc.scrollTop = scY(fri.top + fri.height) - sc.clientHeight * 0.8
      // on the Saturday separator, its day name just under the opaque band so the label already reads Saturday
      else if (n < sat.opens) sc.scrollTop += sentinels()[1].getBoundingClientRect().top - opaqueBottom() + 2
      else sc.scrollTop = scY(sat.top) - bandH
    }
    const saved = sessionStorage.getItem(SCROLL_KEY)
    const go = () => {
      if (!saved) return initial()
      const { x, y } = JSON.parse(saved)
      sc.scrollLeft = x
      sc.scrollTop = y
    }
    scrollToDay.current = (i) => {
      // day 0 is the top; any other day: its separator heading just under the opaque band, like the Saturday-morning open
      const top = i === 0 ? 0 : sc.scrollTop + sentinels()[i - 1].getBoundingClientRect().top - opaqueBottom() + 2
      if (Math.abs(sc.scrollTop - top) < 1) return
      busy.current = true
      const done = () => {
        busy.current = false
        seedDay()
      }
      if ('onscrollend' in sc) sc.addEventListener('scrollend', done, { once: true })
      else setTimeout(done, 700)
      sc.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    go()
    fitAll()
    seedDay()
    let io = observe() // after the scroll, so its first records describe the real position
    requestAnimationFrame(() => setSettled(true))
    // Druk Wide swaps in after first paint and can wrap a stage name, growing the band: redo the band-relative work.
    const bandH = band.current!.offsetHeight
    document.fonts.ready.then(() => {
      fitAll()
      if (band.current!.offsetHeight === bandH) return
      io.disconnect()
      io = observe()
      go()
      seedDay()
    })

    let timer: ReturnType<typeof setTimeout>
    const save = () => {
      clearTimeout(timer)
      timer = setTimeout(() => sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ x: sc.scrollLeft, y: sc.scrollTop })), 150)
    }
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now()
      else if (Date.now() - hiddenAt > 30 * 60000) scrollToNow()
    }
    sc.addEventListener('scroll', save, { passive: true })
    addEventListener('resize', fitAll)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io.disconnect()
      sc.removeEventListener('scroll', save)
      removeEventListener('resize', fitAll)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return (
    <>
      <DayRow dayIdx={dayIdx} settled={settled} />
      <div class={'scroller' + (filter ? ' filter' : '')} ref={scroller}>
        <div class="content">
          <StagesRow dayIdx={dayIdx} settled={settled} bandRef={band} />
          <div class="body" ref={body} style={{ '--pad-bottom': padBottom(now) }}>
            <div class="gutter" style={{ height: totalHeight }}>
              {blocks.flatMap((b) => {
                const labels = []
                // strictly before closing: a day that ends on the hour (Thu 00:00) would put that label on the separator line
                for (let m = 0; m * 60000 < b.closes - b.opens; m += 60) {
                  const top = b.top + m * PX_PER_MIN
                  // the now-pill covers this label anyway
                  if (nowY != null && Math.abs(top - nowY) < 16) continue
                  labels.push(
                    <span class="hour" style={{ top }}>
                      {fmtTime(b.opens + m * 60000)}
                    </span>,
                  )
                }
                return labels
              })}
              {blocks.slice(1).map((b) => (
                <div class="hair" style={{ top: b.top - SEP_H }} />
              ))}
              {nowY != null && (
                <div class="now-pill" style={{ top: nowY }}>
                  {fmtTime(now)}
                </div>
              )}
            </div>
            <div class="cols" ref={cols} style={{ height: totalHeight }}>
              {Array.from({ length: COLS }, (_, i) => (
                <div class="col">
                  {placed
                    .filter((p) => p.col === i)
                    .map((p) => (
                      <SetBlock key={p.set.id} p={p} now={now} starred={starred.includes(p.set.id)} onOpen={onOpen} />
                    ))}
                </div>
              ))}
              {blocks.slice(1).map((b, i) => (
                <div class="sep" style={{ top: b.top - SEP_H, height: SEP_H }}>
                  <i class="sentinel" data-day={i + 1} />
                  <div class="sep-text">
                    <b class="druk">{b.day.label}</b>
                    <span class="muted">
                      {fmtDate(b.opens)} · doors {fmtTime(b.opens)}
                    </span>
                  </div>
                </div>
              ))}
              {nowY != null && <div class="now-line" style={{ top: nowY }} />}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
