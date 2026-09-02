import type { RefObject } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { artistOf, sets, stageName, weekdayOf } from './data'
import { Magnifier, Star } from './icons'
import { search, type Hit } from './search'
import { Sheet } from './Sheet'
import { countdown, fmtRange, t } from './time'

function Highlight({ text, range }: { text: string; range: [number, number] | null }) {
  if (!range) return <>{text}</>
  return (
    <>
      {text.slice(0, range[0])}
      <mark>{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </>
  )
}

function Row({ hit, now, starred, onOpen }: { hit: Hit; now: number; starred: boolean; onOpen: (id: string) => void }) {
  const { set } = hit
  const state = countdown(now, t(set.start), t(set.end))
  return (
    <button class="row" onClick={() => onOpen(set.id)}>
      <span class="row-text">
        <span class="druk row-title">
          <Highlight text={set.title} range={hit.title} />
        </span>
        <span class="row-sub muted">
          {weekdayOf(set)} {fmtRange(t(set.start), t(set.end))} · <Highlight text={stageName(set)} range={hit.stage} /> ·{' '}
          <span class={state === 'on now' ? 'mint' : ''}>{state}</span>
        </span>
      </span>
      {starred && (
        <span class="amber">
          <Star filled size={16} />
        </span>
      )}
    </button>
  )
}

/** Always mounted: the dock focuses `inputRef` synchronously in the tap handler (iOS only raises the keyboard then). */
export function SearchSheet({ open, now, starred, inputRef, onOpen, onClose }: { open: boolean; now: number; starred: string[]; inputRef: RefObject<HTMLInputElement>; onOpen: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  // Clear on close, after the slide-out, never on open: a query typed right after the tap must survive.
  useEffect(() => {
    if (open) return
    inputRef.current?.blur()
    const id = setTimeout(() => setQ(''), 350)
    return () => clearTimeout(id)
  }, [open])

  const hits = q.trim() ? search(q, sets, (s) => artistOf(s)?.name ?? '', stageName) : []

  return (
    <Sheet open={open} top="8vh" label="Search" onClose={onClose}>
      <label class="frost input">
        <Magnifier />
        <input
          ref={inputRef}
          type="search"
          placeholder="Artist or stage"
          enterKeyHint="done"
          autocomplete="off"
          tabIndex={open ? 0 : -1}
          value={q}
          onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.blur()}
        />
      </label>
      <div class="rows">
        {hits.map((h) => (
          <Row key={h.set.id} hit={h} now={now} starred={starred.includes(h.set.id)} onOpen={onOpen} />
        ))}
        {q.trim() && hits.length === 0 && <p class="muted empty">Nothing matches.</p>}
      </div>
    </Sheet>
  )
}
