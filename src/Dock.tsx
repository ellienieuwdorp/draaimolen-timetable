import { useEffect, useRef } from 'preact/hooks'
import { DaySwitch } from './DaySwitch'
import { Close, Magnifier, Star } from './icons'

export type DockMode = { kind: 'grid'; filter: boolean; count: number; day: number } | { kind: 'set'; starred: boolean } | { kind: 'search' } // 'search' (✕ only) also serves the about sheet

export function Dock({ mode, onFilter, onSearch, onStar, onClose, onDay }: { mode: DockMode; onFilter: () => void; onSearch: () => void; onStar: () => void; onClose: () => void; onDay: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  // Keep the dock above the software keyboard.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const place = () => {
      // Only while typing: Safari also resizes the visual viewport when its toolbar collapses during a scroll,
      // and following that would bounce the whole dock mid-animation.
      const typing = document.activeElement instanceof HTMLInputElement
      ref.current!.style.transform = typing ? `translateY(-${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px)` : ''
    }
    document.addEventListener('focusin', place)
    document.addEventListener('focusout', () => setTimeout(place, 50))
    vv.addEventListener('resize', place)
    vv.addEventListener('scroll', place)
    return () => {
      vv.removeEventListener('resize', place)
      vv.removeEventListener('scroll', place)
    }
  }, [])

  return (
    <div class="dock" ref={ref}>
      <div class="dock-left">{mode.kind === 'grid' && <DaySwitch index={mode.day} onSelect={onDay} />}</div>
      <div class="dock-right">
        {mode.kind === 'grid' && (
          <>
            <button class={'frost round' + (mode.filter ? ' active' : '')} aria-label="Show starred sets only" aria-pressed={mode.filter} onClick={onFilter}>
              <Star filled={mode.filter} />
              {mode.count > 0 && <span class="badge">{mode.count}</span>}
            </button>
            <button class="frost round" aria-label="Search" onClick={onSearch}>
              <Magnifier />
            </button>
          </>
        )}
        {mode.kind === 'set' && (
          <button class={'frost round' + (mode.starred ? ' active' : '')} aria-label="Star this set" aria-pressed={mode.starred} onClick={onStar}>
            <Star filled={mode.starred} />
          </button>
        )}
        {mode.kind !== 'grid' && (
          <button class="frost round" aria-label="Close" onClick={onClose}>
            <Close />
          </button>
        )}
      </div>
    </div>
  )
}
