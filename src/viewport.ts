/**
 * iOS home-screen web apps: the first software keyboard shrinks the viewport (innerHeight, visualViewport.height, dvh)
 * and WebKit never grows it back until the app is force-quit. Fixed elements then float ~59px too high above a black
 * band. Toggling display on a full-height element makes WebKit recompute the viewport. Standalone only; Safari itself
 * restores the viewport correctly.
 */
export function installViewportHeal(root: HTMLElement) {
  if (!matchMedia('(display-mode: standalone)').matches) return
  let max = innerHeight
  const heal = () => {
    max = Math.max(max, innerHeight)
    if (max - innerHeight <= 4) return
    root.style.display = 'none'
    void root.offsetHeight // synchronous reflow
    root.style.display = ''
  }
  let timer: ReturnType<typeof setTimeout>
  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(heal, 140)
  }
  addEventListener('resize', () => (max = Math.max(max, innerHeight)))
  document.addEventListener('focusout', later)
  visualViewport?.addEventListener('resize', later)
}
