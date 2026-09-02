import { useRef } from 'preact/hooks'
import type { ComponentChildren } from 'preact'

/**
 * Bottom sheet shell, always mounted so it can animate both in and out: backdrop, drag handle (drag down 80px closes),
 * scrolling body. Closed = slid below the viewport, inert to pointers.
 */
export function Sheet({ open, top, label, onClose, children }: { open: boolean; top: string; label: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null)
  const startY = useRef(0)

  const onDown = (e: PointerEvent) => {
    startY.current = e.clientY
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    ref.current!.classList.add('dragging')
  }
  const onMove = (e: PointerEvent) => {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
    const dy = Math.max(0, e.clientY - startY.current)
    ref.current!.style.transform = `translateY(${dy}px)`
  }
  const onUp = (e: PointerEvent) => {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
    const dy = e.clientY - startY.current
    ref.current!.classList.remove('dragging')
    ref.current!.style.transform = ''
    if (dy > 80) onClose()
  }

  return (
    <>
      <div class={'backdrop' + (open ? ' open' : '')} onClick={onClose} />
      <div class={'sheet' + (open ? ' open' : '')} style={{ top }} role="dialog" aria-modal={open} aria-hidden={!open} aria-label={label} ref={ref}>
        <div class="handle" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span />
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </>
  )
}
