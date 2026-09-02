import { useEffect, useRef, useState } from 'preact/hooks'
import { artistOf, sets, stageName, weekdayOf } from './data'
import { Magnifier, Star } from './icons'
import { search, type Hit } from './search'
import { Sheet } from './Sheet'
import { countdown, fmtRange, t } from './time'
import type { FestivalSet } from './types'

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

export function SearchSheet({ now, starred, onOpen, onClose }: { now: number; starred: string[]; onOpen: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const rest = (s: FestivalSet): Hit => ({ set: s, title: null, stage: null })
  const starredSets = sets.filter((s) => starred.includes(s.id))
  const upcoming = starredSets.filter((s) => now < t(s.end))
  const earlier = starredSets.filter((s) => now >= t(s.end))
  const hits = search(q, sets, (s) => artistOf(s)?.name ?? '', stageName)
  const isStarred = (s: FestivalSet) => starred.includes(s.id)

  return (
    <Sheet top="8vh" label="Search" onClose={onClose}>
      <label class="frost input">
        <Magnifier />
        <input
          ref={input}
          type="search"
          placeholder="Artist or stage"
          enterKeyHint="done"
          autocomplete="off"
          value={q}
          onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && input.current?.blur()}
        />
      </label>
      {q.trim() ? (
        <div class="rows">
          {hits.map((h) => (
            <Row key={h.set.id} hit={h} now={now} starred={isStarred(h.set)} onOpen={onOpen} />
          ))}
          {hits.length === 0 && <p class="muted empty">Nothing matches.</p>}
        </div>
      ) : (
        <>
          <p class="label">Starred · Next up</p>
          <div class="rows">
            {upcoming.map((s) => (
              <Row key={s.id} hit={rest(s)} now={now} starred onOpen={onOpen} />
            ))}
            {starredSets.length === 0 && <p class="muted empty">Star a set and it shows up here.</p>}
          </div>
          {earlier.length > 0 && (
            <>
              <p class="label">Earlier</p>
              <div class="rows earlier">
                {earlier.map((s) => (
                  <Row key={s.id} hit={rest(s)} now={now} starred onOpen={onOpen} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}

