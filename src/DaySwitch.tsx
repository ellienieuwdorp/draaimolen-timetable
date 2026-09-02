import { useEffect, useRef } from 'preact/hooks'
import { days } from './data'

const N = days.length
const SPRING = { stiffness: 520, damping: 34, mass: 0.45 }

/**
 * Segmented Thu / Fri / Sat control for the dock. `index` is the day the grid is showing (the header's day); selecting
 * calls `onSelect`, also for the already-selected day (App scrolls to that day's start). Tap, swipe across the track,
 * arrow keys, Home/End. The label row is repeated inside the thumb and counter-moved, so the label under the thumb
 * reads in the selected colour as it slides.
 */
export function DaySwitch({ index, onSelect }: { index: number; onSelect: (i: number) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const lit = useRef<HTMLDivElement>(null) // white labels, clipped to the thumb
  const pos = useRef(index) // thumb position in segment units
  const vel = useRef(0)
  const target = useRef(index)
  const raf = useRef(0)
  const drag = useRef<{ x0: number; p0: number; moved: boolean } | null>(null)

  const segW = () => (root.current!.clientWidth - 6) / N
  // One moving layer (the thumb) and one clip on a static layer (the lit labels). No nested counter-transforms: iOS
  // ghosted and flickered those inside a backdrop-filtered track.
  const paint = (p: number) => {
    pos.current = p
    const w = segW()
    const x = p * w
    thumb.current!.style.transform = `translateX(${x}px)`
    lit.current!.style.clipPath = `inset(0 ${(N - 1) * w - x}px 0 ${x}px round 21px)`
  }
  const settle = () => {
    let last = performance.now()
    const step = (t: number) => {
      const dt = Math.min(0.032, (t - last) / 1000) || 0.016
      last = t
      const x = pos.current
      const a = (-SPRING.stiffness * (x - target.current) - SPRING.damping * vel.current) / SPRING.mass
      vel.current += a * dt
      const nx = x + vel.current * dt
      if (Math.abs(nx - target.current) < 0.002 && Math.abs(vel.current) < 0.02) {
        paint(target.current)
        vel.current = 0
        raf.current = 0
        return
      }
      paint(nx)
      raf.current = requestAnimationFrame(step)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return paint(target.current)
    if (!raf.current) raf.current = requestAnimationFrame(step)
  }

  // follow the grid's day
  useEffect(() => {
    target.current = index
    if (!drag.current?.moved) settle()
  }, [index])
  useEffect(() => {
    paint(index)
    const onResize = () => paint(pos.current)
    addEventListener('resize', onResize)
    return () => {
      removeEventListener('resize', onResize)
      cancelAnimationFrame(raf.current)
    }
  }, [])

  const choose = (i: number) => onSelect(Math.max(0, Math.min(N - 1, i)))

  const onDown = (e: PointerEvent) => {
    drag.current = { x0: e.clientX, p0: pos.current, moved: false }
    root.current!.setPointerCapture(e.pointerId)
    root.current!.classList.add('pressing')
  }
  const onMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x0
    if (Math.abs(dx) > 6) d.moved = true
    if (d.moved) {
      cancelAnimationFrame(raf.current)
      raf.current = 0
      vel.current = 0
      paint(Math.max(0, Math.min(N - 1, d.p0 + dx / segW())))
    }
  }
  const onUp = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    root.current!.classList.remove('pressing')
    if (e.type === 'pointercancel') return settle()
    if (d.moved) return choose(Math.round(pos.current))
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
      {days.map((d, i) => (
        <button
          type="button"
          class="seg-btn druk"
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          onClick={(e) => e.detail === 0 && choose(i)} // keyboard activation only; pointer taps resolve in onUp
        >
          {d.label.slice(0, 3)}
        </button>
      ))}
      <div class="seg-thumb" aria-hidden="true" ref={thumb} />
      <div class="seg-lit" aria-hidden="true" ref={lit}>
        {days.map((d) => (
          <span class="druk">{d.label.slice(0, 3)}</span>
        ))}
      </div>
    </div>
  )
}
