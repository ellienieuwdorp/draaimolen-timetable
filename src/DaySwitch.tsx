import { useEffect, useRef } from 'preact/hooks'
import { days } from './data'

const N = days.length
// Roughly the reference spring (stiffness 520, damping 34, mass 0.45): ~300 ms, no overshoot.
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const DURATION = 320

/**
 * Segmented Thu / Fri / Sat control for the dock. `index` is the day the grid is showing (the header's day); selecting
 * calls `onSelect`, also for the already-selected day (App scrolls to that day's start). Tap, swipe across the track,
 * arrow keys, Home/End.
 *
 * The thumb is the only thing that moves, and it moves with a Web Animations transform that runs on the compositor:
 * no per-frame JavaScript, no per-frame repaints, nothing for iOS to drop or reorder while the grid scrolls underneath.
 * The selected label just changes colour.
 */
export function DaySwitch({ index, onSelect }: { index: number; onSelect: (i: number) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const anim = useRef<Animation | null>(null)
  const drag = useRef<{ x0: number; startX: number; moved: boolean } | null>(null)
  const lastPointerUp = useRef(0)

  const segW = () => (root.current!.clientWidth - 6) / N
  const currentX = () => {
    const m = new DOMMatrixReadOnly(getComputedStyle(thumb.current!).transform)
    return m.m41
  }
  /** Put the thumb at segment `p`; animated from wherever it visibly is right now. */
  const moveTo = (p: number, animate: boolean) => {
    const el = thumb.current!
    const from = currentX()
    const to = p * segW()
    anim.current?.cancel()
    anim.current = null
    el.style.transform = `translateX(${to}px)` // inline style is the resting truth; the animation only covers the trip
    if (!animate || Math.abs(to - from) < 0.5 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    anim.current = el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: DURATION, easing: EASE })
  }

  useEffect(() => {
    moveTo(index, !drag.current?.moved && thumb.current!.style.transform !== '')
  }, [index])
  useEffect(() => {
    const onResize = () => moveTo(index, false)
    addEventListener('resize', onResize)
    return () => {
      removeEventListener('resize', onResize)
      anim.current?.cancel()
    }
  }, [])

  const choose = (i: number) => onSelect(Math.max(0, Math.min(N - 1, i)))

  const onDown = (e: PointerEvent) => {
    drag.current = { x0: e.clientX, startX: currentX(), moved: false }
    root.current!.setPointerCapture(e.pointerId)
    root.current!.classList.add('pressing')
  }
  const onMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x0
    if (Math.abs(dx) > 6) d.moved = true
    if (d.moved) {
      anim.current?.cancel()
      anim.current = null
      const max = (N - 1) * segW()
      thumb.current!.style.transform = `translateX(${Math.max(0, Math.min(max, d.startX + dx))}px)`
    }
  }
  const onUp = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    lastPointerUp.current = performance.now()
    root.current!.classList.remove('pressing')
    if (e.type === 'pointercancel') return moveTo(index, true)
    if (d.moved) {
      const i = Math.round(currentX() / segW())
      if (i === index) moveTo(index, true) // no index change coming to snap us back
      return choose(i)
    }
    // a tap: pointer capture retargets the click to the track, so resolve the segment from the pointer position
    const rect = root.current!.getBoundingClientRect()
    choose(Math.floor((e.clientX - rect.left - 3) / segW()))
  }
  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
    let i: number | null = null
    if (e.key in step) i = (index + step[e.key] + N) % N
    else if (e.key === 'Home') i = 0
    else if (e.key === 'End') i = N - 1
    if (i === null) return
    e.preventDefault()
    choose(i)
    root.current!.querySelectorAll<HTMLButtonElement>('button')[i]?.focus()
  }

  return (
    <div class="seg" ref={root} role="radiogroup" aria-label="Day" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
      <div class="seg-thumb" aria-hidden="true" ref={thumb} style={{ transform: `translateX(0px)` }} />
      {days.map((d, i) => (
        <button
          type="button"
          class="seg-btn druk"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          // keyboard activation arrives as a click with detail 0; a pointer tap was already handled in onUp
          onClick={(e) => e.detail === 0 && performance.now() - lastPointerUp.current > 400 && choose(i)}
        >
          {d.label.slice(0, 3)}
        </button>
      ))}
    </div>
  )
}
