import { artistOf, stageName, weekdayOf } from './data'
import { SoundCloud } from './icons'
import { Sheet } from './Sheet'
import { countdown, fmtRange, t } from './time'
import type { FestivalSet } from './types'

export function ArtistSheet({ set, now, onClose }: { set: FestivalSet; now: number; onClose: () => void }) {
  const artist = artistOf(set)
  const state = countdown(now, t(set.start), t(set.end))
  const aspect = artist?.imageAspect ?? 0.8
  return (
    <Sheet top="10vh" label={set.title} onClose={onClose}>
      {artist?.image ? (
        <img class="portrait" src={artist.image} alt="" style={{ aspectRatio: aspect }} />
      ) : (
        <div class="portrait frost" style={{ aspectRatio: aspect }} />
      )}
      <h2 class="druk title">{set.title}</h2>
      <p class="meta">
        <span class="druk stage">{stageName(set)}</span>
        {' · '}
        {weekdayOf(set)} {fmtRange(t(set.start), t(set.end))}
        {set.note && ` · ${set.note}`}
        {' · '}
        <span class={state === 'ended' ? 'muted' : 'mint'}>{state}</span>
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
    </Sheet>
  )
}
