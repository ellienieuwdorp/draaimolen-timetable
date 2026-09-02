/** Umami custom event, a no-op when the tracker is absent (dev, tests, blocked, offline). */
export function track(name: string, data?: Record<string, string | number>) {
  ;(window as { umami?: { track: (n: string, d?: Record<string, string | number>) => void } }).umami?.track(name, data)
}
