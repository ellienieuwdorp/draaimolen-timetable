/** Data contract shared by build/fetch.ts (producer) and the app (consumer). Do not change without updating both. */

export type DayId = 'thu' | 'fri' | 'sat'

export interface FestivalData {
  /** Max `_updatedAt` across the source CMS documents, ISO string. Shown as "timetable updated". */
  version: string
  generatedAt: string
  timezone: 'Europe/Amsterdam'
  days: Day[]
  stages: Stage[]
  sets: FestivalSet[]
  /** keyed by slug */
  artists: Record<string, Artist>
}

export interface Day {
  id: DayId
  /** "Thursday" | "Friday" | "Saturday" */
  label: string
  /** "2026-09-04" */
  date: string
  /** doors open, ISO with +02:00 offset, e.g. "2026-09-04T12:00:00+02:00" */
  opens: string
  /** last set ends, ISO with offset (may be past midnight, i.e. next calendar date) */
  closes: string
  /** stages that have sets on this day, in display order */
  stageIds: string[]
  /** short venue note for the header, e.g. "MOB Complex" or "013 Poppodium" */
  venue: string
}

export interface Stage {
  /** 'strobe' | 'moon' | 'aura' | 'forest-rave' | 'the-pit' | 'tunnel' | '013' */
  id: string
  /** display name, e.g. "Forest Rave" */
  name: string
}

export type SetTag = 'live' | 'hybrid' | 'b2b'

export interface FestivalSet {
  /** stable: `${dayId}-${stageId}-${HHmm start}` */
  id: string
  dayId: DayId
  stageId: string
  /** ISO with +02:00 offset */
  start: string
  /** ISO with +02:00 offset */
  end: string
  /** display title in the artist's own casing, e.g. "Cosmo b2b Marie K" */
  title: string
  /** e.g. "Set 1" for The Necks; null otherwise */
  note: string | null
  /** null when the CMS has no artist document for this cell */
  artistSlug: string | null
  tags: SetTag[]
}

export interface Artist {
  slug: string
  name: string
  /** plain-text paragraphs, empty strings removed */
  bio: string[]
  /** app-relative path, e.g. "/img/mari-sakurai.webp"; null if none */
  image: string | null
  /** width / height of the image, e.g. 0.8 */
  imageAspect: number | null
  /** SoundCloud URLs, trimmed, deduplicated, in CMS order */
  soundcloud: string[]
}
