import raw from '../public/data.json'
import type { Artist, FestivalData, FestivalSet } from './types'
import { t } from './time'

export const data = raw as unknown as FestivalData
export const days = data.days
export const sets = [...data.sets].sort((a, b) => t(a.start) - t(b.start))
export const setsById = new Map(sets.map((s) => [s.id, s]))
const stageNames = new Map(data.stages.map((s) => [s.id, s.name]))
export const stageNameOf = (id: string) => stageNames.get(id) ?? id
export const stageName = (s: FestivalSet) => stageNameOf(s.stageId)
export const artistOf = (s: FestivalSet): Artist | undefined => (s.artistSlug ? data.artists[s.artistSlug] : undefined)
export const weekdayOf = (s: FestivalSet) => days.find((d) => d.id === s.dayId)!.label.slice(0, 3)
