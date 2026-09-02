const KEY = 'draaimolen:starred'
export const UPDATED_KEY = 'draaimolen:updated'

/** Sync read from localStorage; [] when empty. */
export function readStarred(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** IndexedDB mirror, for when Safari evicts localStorage of the installed app. */
export const readStarredIdb = () => idb<string[] | undefined>('readonly', (s) => s.get(KEY)).then((v) => (Array.isArray(v) ? v : []), () => [])

export function writeStarred(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {}
  idb('readwrite', (s) => s.put(ids, KEY)).catch(() => {})
}

function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no idb'))
    const open = indexedDB.open('draaimolen', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const req = run(open.result.transaction('kv', mode).objectStore('kv'))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    }
  })
}
