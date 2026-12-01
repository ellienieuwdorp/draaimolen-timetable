import { useEffect, useState } from 'preact/hooks'

/** Sheet state lives in the hash: `#set/<id>`, `#search` or `#about`. One history entry per open sheet, so back closes it. */
export function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash
}

export function openSheet(hash: string) {
  if (history.state?.sheet) history.replaceState({ sheet: true }, '', hash)
  else history.pushState({ sheet: true }, '', hash)
  dispatchEvent(new Event('hashchange'))
}

export function closeSheet() {
  if (history.state?.sheet) history.back()
  else {
    history.replaceState(null, '', location.pathname + location.search)
    dispatchEvent(new Event('hashchange'))
  }
}
