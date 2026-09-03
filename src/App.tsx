import { useEffect, useRef, useState } from 'preact/hooks'
import type { MutableRef } from 'preact/hooks'
import { AboutSheet } from './AboutSheet'
import { ArtistSheet } from './ArtistSheet'
import { setsById } from './data'
import { Dock, type DockMode } from './Dock'
import { Grid } from './Grid'
import { Close } from './icons'
import { closeSheet, openSheet, useHash } from './nav'
import { SearchSheet } from './SearchSheet'
import { readStarred, readStarredIdb, UPDATED_KEY, writeStarred } from './store'
import { getNow } from './time'
import { track } from './track'

const FILTER_KEY = 'draaimolen:filter'
const HINT_KEY = 'draaimolen:hint'

function IosHint() {
  const [show, setShow] = useState(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    const installed = (navigator as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches
    return ios && !installed && !localStorage.getItem(HINT_KEY)
  })
  if (!show) return null
  const dismiss = () => {
    localStorage.setItem(HINT_KEY, '1')
    setShow(false)
  }
  return (
    <div class="hint frost">
      <span>Add to Home Screen for offline use</span>
      <button aria-label="Dismiss" onClick={dismiss}>
        <Close />
      </button>
    </div>
  )
}

export function App() {
  const [now, setNow] = useState(getNow)
  useEffect(() => {
    const id = setInterval(() => setNow(getNow()), 30000)
    return () => clearInterval(id)
  }, [])

  const [starred, setStarred] = useState(readStarred)
  useEffect(() => {
    if (!starred.length) readStarredIdb().then((ids) => ids.length && setStarred(ids))
  }, [])
  const toggleStar = (id: string) => {
    track(starred.includes(id) ? 'unstar' : 'star', { set: id })
    setStarred((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      writeStarred(next)
      return next
    })
  }

  const [filter, setFilter] = useState(() => sessionStorage.getItem(FILTER_KEY) === '1')
  const toggleFilter = () =>
    setFilter((f) => {
      sessionStorage.setItem(FILTER_KEY, f ? '0' : '1')
      return !f
    })

  // the grid's day (what the header shows) and its scroll-to-day handle, both owned by Grid
  const [day, setDay] = useState(0)
  const scrollToDay: MutableRef<(i: number) => void> = useRef(() => {})
  const selectDay = (i: number) => {
    setDay(i)
    scrollToDay.current(i)
    track('day', { day: String(i) })
  }

  const hash = useHash()
  const openSet = hash.startsWith('#set/') ? setsById.get(decodeURIComponent(hash.slice(5))) : undefined
  const searchOpen = hash === '#search'
  const aboutOpen = hash === '#about'
  const open = (id: string) => openSheet('#set/' + id)
  const searchInput = useRef<HTMLInputElement>(null)
  const openSearch = () => {
    searchInput.current?.focus() // inside the tap's own call stack, or iOS keeps the keyboard down
    openSheet('#search')
    track('search')
  }

  const [toast, setToast] = useState(() => sessionStorage.getItem(UPDATED_KEY) === '1')
  useEffect(() => {
    if (!toast) return
    sessionStorage.removeItem(UPDATED_KEY)
    const id = setTimeout(() => setToast(false), 4000)
    return () => clearTimeout(id)
  }, [toast])

  const mode: DockMode = searchOpen || aboutOpen ? { kind: 'search' } : openSet ? { kind: 'set', starred: starred.includes(openSet.id) } : { kind: 'grid', filter, count: starred.length, day }

  return (
    <>
      <Grid now={now} starred={starred} filter={filter} onOpen={open} onDayChange={setDay} scrollToDay={scrollToDay} />
      <ArtistSheet set={openSet} now={now} onClose={closeSheet} />
      <AboutSheet open={aboutOpen} onClose={closeSheet} />
      <SearchSheet open={searchOpen} now={now} starred={starred} inputRef={searchInput} onOpen={open} onClose={closeSheet} />
      <Dock mode={mode} onFilter={toggleFilter} onSearch={openSearch} onStar={() => openSet && toggleStar(openSet.id)} onClose={closeSheet} onDay={selectDay} />
      {toast && (
        <div class="toast frost" role="status">
          Timetable updated
        </div>
      )}
      <IosHint />
    </>
  )
}
