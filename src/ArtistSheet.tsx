import { useRef } from 'preact/hooks'
import { artistOf, stageName, weekdayOf } from './data'
import { SoundCloud } from './icons'
import { Sheet } from './Sheet'
import { countdown, fmtRange, t } from './time'
import type { FestivalSet } from './types'

export function ArtistSheet({ set, now, onClose }: { set: FestivalSet | undefined; now: number; onClose: () => void }) {
  // Keep the last set rendered while the sheet slides out.
  const last = useRef<FestivalSet>()
  if (set) last.current = set
  const shown = set ?? last.current
  const artist = shown && artistOf(shown)
  const aspect = artist?.imageAspect ?? 0.8
  return (
    <Sheet open={!!set} top="10vh" label={shown?.title ?? 'Artist'} onClose={onClose}>
      {shown && (
        <>
          {artist?.image ? (
            <img class="portrait" src={artist.image} alt="" style={{ aspectRatio: aspect }} />
          ) : (
            <div class="portrait frost" style={{ aspectRatio: aspect }} />
          )}
          <h2 class="druk title">{shown.title}</h2>
          <p class="meta">
            <span class="druk stage">{stageName(shown)}</span>
            {' · '}
            {weekdayOf(shown)} {fmtRange(t(shown.start), t(shown.end))}
            {shown.note && ` · ${shown.note}`}
            {' · '}
            {(() => {
              const state = countdown(now, t(shown.start), t(shown.end))
              return <span class={state === 'ended' ? 'muted' : 'mint'}>{state}</span>
            })()}
          </p>
          {artist ? artist.bio.map((p) => <p class="bio">{p}</p>) : <p class="bio muted">No artist info yet.</p>}
          {artist && artist.soundcloud.length > 0 && (
            <>
              <p class="label">Listen on SoundCloud</p>
              <div class="links">
                {artist.soundcloud.map((url) => (
                  <a class="frost round" href={url} target="_blank" rel="noopener" aria-label={`Open ${url.replace(/^https?:\/\//, '')}`}>
                    <SoundCloud />
                  </a>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}
