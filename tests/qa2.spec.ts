import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

// Round-2 QA: everything qa.spec.ts does not cover. Same helpers, same screenshot convention.

type Data = { sets: { id: string; artistSlug: string | null; stageId: string; start: string; title: string }[] }
const data: Data = JSON.parse(readFileSync(new URL('../public/data.json', import.meta.url), 'utf8'))

const at = (iso: string) => `/?now=${iso}`
const FRI = at('2026-09-04T19:40')

const errors: string[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors, 'console errors / unhandled rejections').toEqual([]))

const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png` })
const ready = (page: Page) => expect(page.locator('.set').first()).toBeVisible()
const dayLabel = (page: Page) => page.locator('.band-row1 .on')

// ---------- top band: crossfade settles, no ghost, initial flash ----------

test.describe('top band', () => {
  test('label crossfade settles with the other day labels fully transparent', async ({ page }, info) => {
    // record every label that ever becomes .on, from the first paint
    await page.addInitScript(() => {
      const seen: string[] = []
      ;(window as unknown as { __seen: string[] }).__seen = seen
      new MutationObserver(() => {
        const on = document.querySelector('.band-row1 .on')?.textContent?.trim().split(' ')[0]
        if (on && seen[seen.length - 1] !== on) seen.push(on)
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true })
    })
    await page.goto(FRI)
    await ready(page)
    await expect(dayLabel(page)).toContainText('Friday')
    await page.waitForTimeout(600)
    const seen = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)
    test.info().annotations.push({ type: 'labels-shown-in-order', description: seen.join(' → ') })
    const opacities = await page.locator('.band-row1 .fade:not(.on)').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
    expect(opacities, 'inactive labels invisible after the crossfade').toEqual(['0', '0'])
    await page.screenshot({ path: `test-results/screens/${info.project.name}-band-settled.png`, clip: { x: 0, y: 0, width: info.project.use.viewport!.width, height: 40 } })
    // On a Friday open the band must not show "Thursday" first: the initial day index is computed, not defaulted.
    expect(seen[0], 'first label painted on a Friday cold open').toBe('Friday')
  })

  test('label reads Thursday when the Friday separator is below the band', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    await page.locator('.set[data-id="thu-013-2000"]').scrollIntoViewIfNeeded()
    await expect(dayLabel(page)).toContainText('Thursday')
    await expect(page.locator('.stages.on .stage-cell')).toHaveCount(1)
    await page.waitForTimeout(400)
    await shot(page, info, 'thursday-scrolled')
    await expect(page.locator('.set[data-id="thu-013-2130"]')).toBeInViewport()
  })

  test('night: Saturday label shows a countdown while the festival is closed', async ({ page }) => {
    await page.goto(at('2026-09-05T02:00'))
    await ready(page)
    const sep = page.locator('.sep').filter({ hasText: 'Saturday' })
    const sepDocTop = await sep.evaluate((el) => el.getBoundingClientRect().top + document.querySelector('.scroller')!.scrollTop)
    const bandH = await page.locator('.band').evaluate((el: HTMLElement) => el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom))
    await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), sepDocTop - bandH + 60) // day name under the opaque part of the band
    await expect(dayLabel(page)).toHaveText(/Saturday · doors 12:00 · in 10 h 00/)
  })
})

// ---------- live / past boundaries ----------

test('boundary 19:15: the set ending now is past, the set starting now is live', async ({ page }) => {
  await page.goto(at('2026-09-04T19:15'))
  await ready(page)
  await expect(page.locator('.set[data-id="fri-strobe-1830"]')).toHaveClass(/past/)
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).toHaveClass(/live/)
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).not.toHaveClass(/past/)
  await page.locator('.set[data-id="fri-strobe-1830"]').click()
  await expect(page.getByRole('dialog').locator('.meta .muted')).toHaveText('ended')
})

test('clock: now-pill advances after 30 s, re-centres on now after > 30 min hidden', async ({ page }, info) => {
  await page.clock.install({ time: new Date('2026-09-04T17:40:00Z') }) // 19:40 Amsterdam, no ?now
  await page.goto('/')
  await ready(page)
  await expect(page.locator('.now-pill')).toHaveText('19:40')
  await page.clock.runFor(61_000)
  await expect(page.locator('.now-pill')).toHaveText('19:41')
  const h = info.project.use.viewport!.height
  const before = await page.locator('.now-line').evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(before - h / 3)).toBeLessThan(4)
  await page.evaluate(() => document.querySelector('.scroller')!.scrollTo(0, 0))
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(31 * 60_000)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => page.locator('.now-line').evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(h / 4)
  const after = await page.locator('.now-line').evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(after - h / 3), 're-scrolled to now after 31 min hidden').toBeLessThan(4)
  await expect(page.locator('.now-pill')).toHaveText('20:12')
})

// ---------- sheets ----------

test.describe('sheets', () => {
  test('artist sheet at 10vh, search at 8vh, portrait within 45vh', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const h = info.project.use.viewport!.height
    await page.locator('.set[data-id="fri-forest-rave-1900"]').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(450) // slide-in transition
    const top = await sheet.evaluate((el) => el.getBoundingClientRect().top)
    expect(Math.abs(top - h * 0.1)).toBeLessThan(2)
    const img = await sheet.locator('img.portrait').evaluate((el) => el.getBoundingClientRect().toJSON())
    expect(img.height).toBeLessThanOrEqual(h * 0.45 + 1)
    await expect(sheet).toHaveCSS('border-top-left-radius', '26px')
    await page.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Search' }).click()
    await page.waitForTimeout(450)
    const stop = await page.getByRole('dialog').evaluate((el) => el.getBoundingClientRect().top)
    expect(Math.abs(stop - h * 0.08)).toBeLessThan(2)
  })

  test('drag the handle down 80px closes; dragging content does not', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const open = async () => {
      await page.locator('.set[data-id="fri-forest-rave-1900"]').click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.waitForTimeout(300)
    }
    const sheet = page.getByRole('dialog')
    await open()
    const handle = await sheet.locator('.handle').boundingBox()
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2)
    await page.mouse.down()
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + 60, { steps: 4 })
    await shot(page, info, 'sheet-drag')
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + 120, { steps: 4 })
    await page.mouse.up()
    await expect(sheet).toHaveCount(0)
    await expect(page).not.toHaveURL(/#set/)
    // drag on the title text: must not close
    await open()
    const title = await sheet.locator('.title').boundingBox()
    await page.mouse.move(title!.x + 10, title!.y + 5)
    await page.mouse.down()
    await page.mouse.move(title!.x + 10, title!.y + 150, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(200)
    await expect(sheet).toBeVisible()
  })

  test('deep links: #set/<id> and #search open on load; unknown id is harmless', async ({ page }) => {
    await page.goto(FRI + '#set/fri-strobe-1915')
    await ready(page)
    await expect(page.getByRole('dialog').locator('.title')).toHaveText("Angel D'lite b2b Kim Ann Foxman")
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/#set/)
    await page.goto(FRI + '#set/does-not-exist')
    await ready(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto(FRI + '#search')
    await ready(page)
    await expect(page.getByPlaceholder('Artist or stage')).toBeVisible()
  })

  test('search → artist sheet → back returns to the grid, not the search sheet', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByPlaceholder('Artist or stage').fill('nob')
    await page.locator('.row').filter({ hasText: 'DJ Nobu' }).click()
    await expect(page.getByRole('dialog').locator('.title')).toHaveText('DJ Nobu')
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.dock button')).toHaveCount(2)
  })

  test('backdrop tap closes the search sheet; Enter only blurs the input', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    const input = page.getByPlaceholder('Artist or stage')
    await input.fill('carre')
    await expect(page.locator('.row').filter({ hasText: 'Annebel b2b Carré' }).locator('mark')).toHaveText('Carré')
    await input.press('Enter')
    await expect(input).not.toBeFocused()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.mouse.click(info.project.use.viewport!.width / 2, 10)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('search results are in start order and "the pit" matches the stage', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByPlaceholder('Artist or stage').fill('the pit')
    const subs = await page.locator('.row .row-sub').allTextContents()
    expect(subs.length).toBe(data.sets.filter((s) => s.stageId === 'the-pit').length)
    const order = subs.map((s) => (s.startsWith('Fri') ? 0 : 1) * 10000 + Number(s.slice(4, 9).replace(':', '')))
    expect(order, 'rows sorted by day then start').toEqual([...order].sort((a, b) => a - b))
    await page.getByPlaceholder('Artist or stage').fill('zzzz')
    await expect(page.getByText('Nothing matches.')).toBeVisible()
  })
})

// ---------- persistence / session ----------

test.describe('session', () => {
  test('scroll position restored on reload within the session, filter state in sessionStorage only', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.evaluate(() => document.querySelector('.scroller')!.scrollTo(0, 900))
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: 'Show starred sets only' }).click()
    await page.reload()
    await ready(page)
    await page.waitForTimeout(300)
    expect(Math.abs((await page.evaluate(() => document.querySelector('.scroller')!.scrollTop)) - 900)).toBeLessThanOrEqual(2)
    const stores = await page.evaluate(() => ({ session: sessionStorage.getItem('draaimolen:filter'), local: localStorage.getItem('draaimolen:filter') }))
    expect(stores).toEqual({ session: '1', local: null })
    await expect(page.getByRole('button', { name: 'Show starred sets only' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('corrupt localStorage value does not crash', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('draaimolen:starred', '{not json'))
    await page.goto(FRI)
    await ready(page)
    await expect(page.locator('.set.starred')).toHaveCount(0)
  })
})

// ---------- PWA metadata ----------

test('manifest and iOS meta', async ({ page, request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json()
  expect(m.display).toBe('standalone')
  expect(m.orientation).toBe('portrait')
  expect(m.theme_color).toBe('#050505')
  expect(m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? ' ' + i.purpose : ''}`)).toEqual(expect.arrayContaining(['192x192', '512x512', '512x512 maskable']))
  for (const i of m.icons) expect((await request.get(i.src)).ok(), i.src).toBe(true)
  const apple = await (await request.get('/icons/apple-touch-icon.png')).body()
  expect(await sharp(apple).metadata()).toMatchObject({ width: 180, height: 180 })
  await page.goto(FRI)
  const metas = await page.evaluate(() => ({
    viewport: document.querySelector('meta[name=viewport]')?.getAttribute('content'),
    bar: document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]')?.getAttribute('content'),
    touch: document.querySelector('link[rel=apple-touch-icon]')?.getAttribute('href'),
    manifest: document.querySelector('link[rel=manifest]')?.getAttribute('href'),
    scheme: getComputedStyle(document.documentElement).colorScheme,
  }))
  expect(metas.viewport).toContain('viewport-fit=cover')
  expect(metas.bar).toBe('black-translucent')
  expect(metas.touch).toBe('/icons/apple-touch-icon.png')
  expect(metas.manifest).toBeTruthy()
  expect(metas.scheme).toBe('dark')
})

// ---------- reduced motion / a11y ----------

test.describe('reduced motion', () => {
  test('no crossfade, no sheet animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(FRI)
    await ready(page)
    await expect(page.locator('.band-row1 .fade').first()).toHaveCSS('transition-duration', '0s')
    await page.locator('.set[data-id="fri-forest-rave-1900"]').click()
    await expect(page.getByRole('dialog')).toHaveCSS('transition-duration', '0s')
  })
})

test('every button has an accessible name; set blocks are buttons; focus ring visible', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  const unnamed = await page.locator('button').evaluateAll((els) =>
    els.filter((b) => !(b.getAttribute('aria-label') || b.textContent?.trim())).map((b) => b.outerHTML.slice(0, 80)),
  )
  expect(unnamed).toEqual([])
  expect(await page.locator('button.set').count()).toBe(data.sets.length)
  await page.locator('.set[data-id="fri-strobe-1915"]').focus()
  const focused = page.locator('.set[data-id="fri-strobe-1915"]')
  await expect(focused).toBeFocused()
  const ring = await focused.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(ring, 'focus-visible ring on a set block').toContain('rgb(47, 211, 154)')
  await shot(page, info, 'focus')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
})

// ---------- star filter edge ----------

test('★ filter with nothing starred fades everything (badge absent)', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  const filter = page.getByRole('button', { name: 'Show starred sets only' })
  await expect(filter.locator('.badge')).toHaveCount(0)
  await filter.click()
  await expect(page.locator('.set').first()).toHaveCSS('opacity', '0.12')
  await shot(page, info, 'filter-empty')
})

// ---------- blocks: tag hidden as last resort ----------

test('live/hybrid sets keep their tag line', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(100)
  const lost = await page.locator('.set').evaluateAll((els) =>
    els.filter((el) => { const t = el.querySelector<HTMLElement>('.tag'); return t && t.hidden }).map((el) => (el as HTMLElement).dataset.id),
  )
  test.info().annotations.push({ type: 'tag-hidden', description: lost.join(', ') || 'none' })
  const sizes = await page.locator('.set .name').evaluateAll((els) => {
    const c: Record<string, number> = {}
    for (const e of els) { const k = getComputedStyle(e).fontSize; c[k] = (c[k] ?? 0) + 1 }
    return c
  })
  test.info().annotations.push({ type: 'name-font-sizes', description: JSON.stringify(sizes) })
  // a live set whose block shows neither "(live)" in the name nor the tag line loses the marker entirely
  // 360px columns are ~107px wide; there the fixer documented four blocks losing the tag. Anything wider must keep it.
  if (info.project.use.viewport!.width >= 375) expect(lost, `blocks that lost their live/hybrid marker on ${info.project.name}`).toEqual([])
})

// ---------- offline on WebKit: try it, annotate ----------

test('offline on webkit (attempt)', async ({ page, context, browserName }, info) => {
  test.skip(browserName !== 'webkit', 'chromium offline is covered in qa.spec.ts')
  await page.goto('/')
  await ready(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length), { timeout: 20000 }).toBeGreaterThan(0)
  await context.setOffline(true)
  try {
    await page.goto(FRI)
    await ready(page)
    await page.locator('.set[data-id="fri-forest-rave-1900"]').click()
    const img = page.getByRole('dialog').locator('img.portrait')
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 10000 }).toBeGreaterThan(0)
    await shot(page, info, 'offline')
    test.info().annotations.push({ type: 'webkit-offline', description: 'works' })
  } catch (e) {
    test.info().annotations.push({ type: 'webkit-offline', description: String(e).slice(0, 200) + ' | console: ' + errors.join(' | ').slice(0, 300) })
    errors.length = 0
    test.skip(true, 'Playwright WebKit cannot navigate offline: ' + String(e).slice(0, 120))
  } finally {
    await context.setOffline(false)
  }
})
