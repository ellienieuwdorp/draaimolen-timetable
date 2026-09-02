import { useRef } from 'preact/hooks'
import type { ComponentChildren } from 'preact'

/** Bottom sheet shell: backdrop, drag handle (drag down 80px closes), scrolling body. */
export function Sheet({ top, label, onClose, children }: { top: string; label: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null)
  const startY = useRef(0)

  const onDown = (e: PointerEvent) => {
    startY.current = e.clientY
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
    const dy = Math.max(0, e.clientY - startY.current)
    ref.current!.style.transform = `translateY(${dy}px)`
  }
  const onUp = (e: PointerEvent) => {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
    const dy = e.clientY - startY.current
    ref.current!.style.transform = ''
    if (dy > 80) onClose()
  }

  return (
    <>
      <div class="backdrop" onClick={onClose} />
      <div class="sheet" style={{ top }} role="dialog" aria-modal="true" aria-label={label} ref={ref}>
        <div class="handle" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
          <span />
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </>
  )
}
