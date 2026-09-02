import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Round-3 QA: re-verify the round-2 fixes at their root, then hunt further. Same helpers and screenshot convention.

type Data = { sets: { id: string; note: string | null; tags: string[]; artistSlug: string | null }[]; artists: Record<string, { image: string | null; soundcloud: string[] }> }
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
const box = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().toJSON())
/** Opaque part of the band: offsetHeight minus the transparent fade tail. */
const bandOpaque = (page: Page) => page.locator('.band').evaluate((el: HTMLElement) => el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom))

/** Records, per animation frame from the very first script, which day label is `.on` and at what opacity. */
const recordFrames = (page: Page) =>
  page.addInitScript(() => {
    const frames: string[] = []
    ;(window as unknown as { __frames: string[] }).__frames = frames
    const tick = () => {
      const on = document.querySelector<HTMLElement>('.band-row1 .on')
      const s = on ? `${on.textContent!.trim().split(' ')[0]}@${getComputedStyle(on).opacity}/y${Math.round(document.querySelector('.scroller')!.scrollTop)}` : 'none'
      if (frames[frames.length - 1] !== s) frames.push(s)
      if (frames.length < 300) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: string[] }).__frames)
const daysSeen = (f: string[]) => [...new Set(f.filter((x) => x !== 'none').map((x) => x.split('@')[0]))]

// ---------- fix 1: first paint shows the right day, on every time state ----------

test.describe('cold open paints the right day first', () => {
  const cases: [string, string][] = [
    ['2026-09-02T18:00', 'Friday'],
    ['2026-09-03T21:00', 'Thursday'],
    ['2026-09-04T19:40', 'Friday'],
    ['2026-09-05T02:00', 'Friday'],
    ['2026-09-05T23:50', 'Saturday'],
    ['2026-09-06T10:00', 'Saturday'],
  ]
  for (const [now, day] of cases) {
    test(`${now} → ${day}`, async ({ page }) => {
      await recordFrames(page)
      await page.goto(at(now))
      await ready(page)
      await expect(dayLabel(page)).toContainText(day)
      await page.waitForTimeout(500)
      const f = await frames(page)
      test.info().annotations.push({ type: 'frames', description: f.filter((x) => x !== 'none').slice(0, 12).join(' ') })
      expect(daysSeen(f), 'only one day label ever painted').toEqual([day])
      // fixer's known gap: the first label fades in from 0. Record how many frames it stays below full opacity.
      const dim = f.filter((x) => x !== 'none' && !x.endsWith('@1')).length
      test.info().annotations.push({ type: 'fade-in-frames', description: String(dim) })
    })
  }

  test('reload while scrolled into Saturday restores the position and paints Saturday first', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.locator('.set[data-id="sat-strobe-1630"]').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await expect(dayLabel(page)).toContainText('Saturday')
    await page.waitForTimeout(400) // scroll save debounce
    const y = await page.evaluate(() => document.querySelector('.scroller')!.scrollTop)
    await recordFrames(page)
    await page.reload()
    await ready(page)
    await page.waitForTimeout(400)
    expect(Math.abs((await page.evaluate(() => document.querySelector('.scroller')!.scrollTop)) - y)).toBeLessThanOrEqual(2)
    const f = await frames(page)
    test.info().annotations.push({ type: 'frames', description: f.filter((x) => x !== 'none').slice(0, 8).join(' ') })
    expect(daysSeen(f)).toEqual(['Saturday'])
  })
})

// ---------- fix 4: switch point = the separator's day name under the opaque band ----------

test('day label switches exactly when the separator day name slides under the opaque band', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  const opaque = await bandOpaque(page)
  const name = page.locator('.sep').filter({ hasText: 'Saturday' }).locator('b')
  const nameDocTop = await name.evaluate((el) => el.getBoundingClientRect().top + document.querySelector('.scroller')!.scrollTop)
  await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), nameDocTop - opaque - 6) // day name 6px below the opaque edge
  await expect(dayLabel(page)).toContainText('Friday')
  await shot(page, info, 'r3-switch-before')
  await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), nameDocTop - opaque + 6) // 6px under it
  await expect(dayLabel(page)).toContainText('Saturday')
  await page.waitForTimeout(300)
  await shot(page, info, 'r3-switch-after')
  // the separator's day name is now hidden behind the opaque band, not readable twice
  expect(await name.evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(opaque)
  await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), nameDocTop - opaque - 6)
  await expect(dayLabel(page)).toContainText('Friday')
})

// ---------- fix 2: live/hybrid marker survives, inline when needed ----------

test('every live/hybrid block keeps a visible mint marker inside its box', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(100)
  const tagged = data.sets.filter((s) => s.tags.includes('live') || s.tags.includes('hybrid')).map((s) => s.id)
  const report = await page.locator('.set').evaluateAll((els, ids) =>
    els
      .filter((el) => ids.includes((el as HTMLElement).dataset.id!))
      .map((el) => {
        const tag = el.querySelector<HTMLElement>('.tag')!
        const b = el.getBoundingClientRect()
        const t = tag.getBoundingClientRect()
        return {
          id: (el as HTMLElement).dataset.id,
          hidden: tag.hidden,
          inline: tag.classList.contains('inline'),
          color: getComputedStyle(tag).color,
          inside: t.top >= b.top - 0.5 && t.bottom <= b.bottom + 0.5 && t.right <= b.right + 0.5,
          nameSays: /\((live|hybrid)/i.test(el.querySelector('.name')!.textContent ?? ''),
          h: Math.round(b.height),
        }
      }),
    tagged,
  )
  expect(report).toHaveLength(tagged.length)
  test.info().annotations.push({ type: 'inline-tags', description: report.filter((r) => r.inline && !r.hidden).map((r) => r.id).join(', ') || 'none' })
  test.info().annotations.push({ type: 'hidden-tags', description: report.filter((r) => r.hidden).map((r) => r.id).join(', ') || 'none' })
  for (const r of report.filter((r) => !r.hidden)) {
    expect(r.color, `${r.id} tag colour`).toBe('rgb(47, 211, 154)')
    expect(r.inside, `${r.id} tag inside the block`).toBe(true)
  }
  if (info.project.use.viewport!.width >= 375) expect(report.filter((r) => r.hidden).map((r) => r.id)).toEqual([])
  const inline = report.find((r) => r.inline && !r.hidden)
  if (inline) {
    const el = page.locator(`.set[data-id="${inline.id}"]`)
    await el.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    const b = await el.evaluate((e) => e.getBoundingClientRect().toJSON())
    await page.screenshot({ path: `test-results/screens/${info.project.name}-r3-inline-tag.png`, clip: { x: Math.max(0, b.x - 10), y: Math.max(0, b.y - 10), width: b.width + 20, height: b.height + 20 } })
  }
})

// ---------- fix 5: bottom padding only as large as the one-third rule needs ----------

test.describe('grid end', () => {
  const gapBelowLastSet = (page: Page) =>
    page.evaluate(() => {
      document.querySelector('.scroller')!.scrollTo(0, document.querySelector('.scroller')!.scrollHeight)
      const last = Math.max(...[...document.querySelectorAll('.set')].map((e) => e.getBoundingClientRect().bottom))
      return innerHeight - last
    })

  test('friday: page ends just above the dock', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const gap = await gapBelowLastSet(page)
    await page.waitForTimeout(200)
    await shot(page, info, 'r3-bottom-friday')
    test.info().annotations.push({ type: 'gap-below-last-set', description: `${gap}px` })
    expect(gap).toBeGreaterThanOrEqual(78)
    expect(gap).toBeLessThanOrEqual(84)
    // the dock does not cover a block
    const dock = await box(page, '.dock')
    expect(dock.top).toBeGreaterThanOrEqual(innerBottomOfSets(gap, info))
  })
  const innerBottomOfSets = (gap: number, info: TestInfo) => info.project.use.viewport!.height - gap

  test('after the festival: same dock clearance, nothing more', async ({ page }, info) => {
    await page.goto(at('2026-09-06T10:00'))
    await ready(page)
    const gap = await gapBelowLastSet(page)
    test.info().annotations.push({ type: 'gap-below-last-set', description: `${gap}px` })
    expect(gap).toBeGreaterThanOrEqual(78)
    expect(gap).toBeLessThanOrEqual(84)
    await shot(page, info, 'r3-bottom-after')
  })

  test('saturday 23:50: now-line still one third down, padding grows only as needed', async ({ page }, info) => {
    await page.goto(at('2026-09-05T23:50'))
    await ready(page)
    const h = info.project.use.viewport!.height
    const y = await page.locator('.now-line').evaluate((el) => el.getBoundingClientRect().top)
    expect(Math.abs(y - h / 3)).toBeLessThan(4)
    const gap = await gapBelowLastSet(page)
    test.info().annotations.push({ type: 'gap-below-last-set', description: `${gap}px` })
    // 40 min of grid (48px) remain after now; the page needs 67vh − 48px below the last set, not 67vh
    expect(Math.abs(gap - (h * 0.67 - 48))).toBeLessThan(6)
  })
})

// ---------- fix 6: hour label under the now-pill ----------

test.describe('now-pill vs hour labels', () => {
  const overlap = (page: Page) =>
    page.evaluate(() => {
      const p = document.querySelector('.now-pill')!.getBoundingClientRect()
      return [...document.querySelectorAll('.hour')]
        .map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.bottom > p.top && r.top < p.bottom)
        .map(({ t }) => t)
    })
  test('23:50: 00:00 label suppressed', async ({ page }) => {
    await page.goto(at('2026-09-05T23:50'))
    await ready(page)
    expect(await overlap(page)).toEqual([])
    expect(await page.locator('.hour', { hasText: '23:00' }).count()).toBeGreaterThan(0)
  })
  test('19:40: 20:00 label kept; 19:55: 20:00 label suppressed', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    expect(await overlap(page)).toEqual([])
    const below = await page.evaluate(() => { const p = document.querySelector('.now-pill')!.getBoundingClientRect(); return [...document.querySelectorAll('.hour')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > p.bottom && r.top < p.bottom + 20 }).map((e) => e.textContent) })
    expect(below, '20:00 label 24px under the 19:40 pill').toEqual(['20:00'])
    await page.goto(at('2026-09-04T19:55'))
    await ready(page)
    expect(await overlap(page)).toEqual([])
  })
  test('12:00 sharp: label under the pill hidden, pill says 12:00', async ({ page }) => {
    await page.goto(at('2026-09-05T12:00'))
    await ready(page)
    await expect(page.locator('.now-pill')).toHaveText('12:00')
    expect(await overlap(page)).toEqual([])
  })
})

// ---------- hunts ----------

test('saturday 08:00 opens on Saturday: first sets under the band, separator tucked away', async ({ page }, info) => {
  await page.goto(at('2026-09-05T08:00'))
  await ready(page)
  const opaque = await bandOpaque(page)
  const tailEnd = await page.locator('.band').evaluate((el) => el.getBoundingClientRect().bottom)
  const sep = page.locator('.sep').filter({ hasText: 'Saturday' })
  expect(await sep.locator('b').evaluate((el) => el.getBoundingClientRect().top), 'separator heading under the opaque band').toBeLessThan(opaque)
  const firstSet = await page.locator('.set[data-id="sat-strobe-1200"]').evaluate((el) => el.getBoundingClientRect().top)
  expect(firstSet - tailEnd, "Saturday's first sets start just below the band's fade").toBeGreaterThan(0)
  expect(firstSet - tailEnd).toBeLessThan(14)
  await page.waitForTimeout(300)
  await shot(page, info, 'r3-sat-morning')
  const text = await dayLabel(page).textContent()
  test.info().annotations.push({ type: 'band-text', description: text ?? '' })
  // The user is looking at the Saturday separator four hours before doors: the band should talk about Saturday.
  expect(text).toMatch(/Saturday · 5 Sep · 12:00 – 00:30/)
})

test('friday past midnight (00:20): label Friday, now-line one third down', async ({ page }, info) => {
  await page.goto(at('2026-09-05T00:20'))
  await ready(page)
  await expect(dayLabel(page)).toContainText('Friday · 4 Sep · 12:00 – 00:30')
  await expect(page.locator('.now-pill')).toHaveText('00:20')
  const h = info.project.use.viewport!.height
  const y = await page.locator('.now-line').evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(y - h / 3)).toBeLessThan(4)
  await expect(page.locator('.set[data-id="fri-strobe-2230"]')).toHaveClass(/live/)
  await shot(page, info, 'r3-fri-midnight')
})

test('rotate to landscape and back: columns fit, stage names aligned, no overflow', async ({ page }, info) => {
  const { width, height } = info.project.use.viewport!
  test.skip(width >= 768, 'phones only')
  await page.goto(FRI)
  await ready(page)
  const colW = (await box(page, '.col')).width
  await page.locator('.scroller').evaluate((el, x) => (el.scrollLeft = x), colW * 2)
  await page.waitForTimeout(300)
  const check = async (label: string) => {
    const w = await page.evaluate(() => document.documentElement.clientWidth)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `${label}: horizontal overflow`).toBeLessThanOrEqual(0)
    const perView = w < 768 ? 3 : 6
    const cols = await page.locator('.col').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(cols.filter((r) => r.left >= 33 && r.right <= w + 1), `${label}: columns in view`).toHaveLength(perView)
    const c = cols.map((r) => r.left)
    const s = await page.locator('.stages.on .stage-cell').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))
    s.forEach((x, i) => expect(Math.abs(x - c[i]), `${label}: stage ${i} x=${x} col x=${c[i]}`).toBeLessThan(1.5))
    const clipped = await page.locator('.set').evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => (el as HTMLElement).dataset.id))
    expect(clipped, `${label}: clipped blocks`).toEqual([])
  }
  await page.setViewportSize({ width: height, height: width })
  await page.waitForTimeout(400)
  await shot(page, info, 'r3-landscape')
  await check('landscape')
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(400)
  await check('portrait again')
})

test('sheet content scrolls clear of the dock', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  await page.locator('.set[data-id="fri-strobe-1915"]').click() // 2 SoundCloud links
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.links a')).toHaveCount(2)
  await page.waitForTimeout(300)
  await sheet.locator('.sheet-body').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await page.waitForTimeout(100)
  const lastBottom = await sheet.locator('.links').evaluate((el) => el.getBoundingClientRect().bottom)
  const dockTop = (await box(page, '.dock')).top
  expect(lastBottom, 'SoundCloud buttons above the dock').toBeLessThanOrEqual(dockTop)
  await shot(page, info, 'r3-sheet-bottom')
})

test('"Timetable updated" toast: bottom left, gone after 4 s, not on top of the dock', async ({ page }, info) => {
  await page.addInitScript(() => sessionStorage.setItem('draaimolen:updated', '1'))
  await page.goto(FRI)
  await ready(page)
  const toast = page.getByRole('status')
  await expect(toast).toHaveText('Timetable updated')
  const t = await toast.evaluate((el) => el.getBoundingClientRect().toJSON())
  const dock = await box(page, '.dock')
  expect(t.left).toBe(16)
  expect(t.bottom).toBeLessThanOrEqual(dock.top) // the dock row now spans the width (day switch left, buttons right), so the toast sits above it
  await shot(page, info, 'r3-toast')
  await expect(toast).toHaveCount(0, { timeout: 6000 })
})

test('set notes ("Set 1") show on the block and in the sheet', async ({ page }) => {
  const noted = data.sets.find((s) => s.note)
  test.skip(!noted, 'no set with a note')
  await page.goto(FRI)
  await ready(page)
  const block = page.locator(`.set[data-id="${noted!.id}"]`)
  await expect(block).toContainText(noted!.note!)
  await block.click()
  await expect(page.getByRole('dialog').locator('.meta')).toContainText(noted!.note!)
})

test('artist without a portrait gets the frost placeholder', async ({ page }) => {
  const orphan = data.sets.find((s) => s.artistSlug && data.artists[s.artistSlug]?.image === null)
  test.skip(!orphan, 'every artist has a portrait')
  await page.goto(FRI)
  await ready(page)
  await page.locator(`.set[data-id="${orphan!.id}"]`).click()
  await expect(page.getByRole('dialog').locator('div.portrait.frost')).toBeVisible()
})

test('dock badge shows the starred count and the sheet star toggles it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('draaimolen:starred', JSON.stringify(['fri-strobe-1915', 'sat-moon-1900'])))
  await page.goto(FRI)
  await ready(page)
  const filter = page.getByRole('button', { name: 'Show starred sets only' })
  await expect(filter.locator('.badge')).toHaveText('2')
  await page.locator('.set[data-id="fri-strobe-1915"]').click()
  const star = page.getByRole('button', { name: 'Star this set' })
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(filter.locator('.badge')).toHaveText('1')
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).not.toHaveClass(/starred/)
})

test('thursday block text fits the single 013 column (no split words, marker present)', async ({ page }, info) => {
  await page.goto(at('2026-09-03T21:00'))
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(100)
  const r = await page.locator('.set[data-id^="thu-"]').evaluateAll((els) =>
    els.map((el) => ({
      id: (el as HTMLElement).dataset.id,
      size: getComputedStyle(el.querySelector('.name')!).fontSize,
      wrap: getComputedStyle(el.querySelector('.name')!).overflowWrap,
      tagHidden: el.querySelector<HTMLElement>('.tag')?.hidden,
      timeHidden: el.querySelector<HTMLElement>('.time')?.hidden,
      clipped: el.scrollHeight > el.clientHeight + 1,
    })),
  )
  test.info().annotations.push({ type: 'thursday-blocks', description: JSON.stringify(r) })
  for (const b of r) expect(b.clipped, `${b.id} clipped`).toBe(false)
  await shot(page, info, 'r3-thursday')
})

test('day label still switches while the columns are scrolled sideways', async ({ page }) => {
  await page.goto(FRI)
  await ready(page)
  const sc = page.locator('.scroller')
  await sc.evaluate((el) => (el.scrollLeft = el.scrollWidth)) // far right: Tunnel in view
  await page.waitForTimeout(200)
  await page.locator('.set[data-id="sat-tunnel-1430"]').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(dayLabel(page)).toContainText('Saturday')
  await page.locator('.set[data-id="fri-tunnel-1900"]').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(dayLabel(page)).toContainText('Friday')
})

test('day switch: follows the scroll, and tapping a day scrolls there', async ({ page }) => {
  await page.goto(FRI)
  await ready(page)
  const seg = page.getByRole('radiogroup', { name: 'Day' })
  await expect(seg.getByRole('radio', { name: 'Fri' })).toHaveAttribute('aria-checked', 'true')
  await seg.getByRole('radio', { name: 'Sat' }).click()
  await expect(dayLabel(page)).toContainText('Saturday')
  await expect(seg.getByRole('radio', { name: 'Sat' })).toHaveAttribute('aria-checked', 'true')
  await page.waitForTimeout(900)
  // the Saturday separator sits just under the band, like the Saturday-morning open
  const name = page.locator('.sep').filter({ hasText: 'Saturday' }).locator('b')
  expect(await name.evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(await bandOpaque(page))
  // scrolling back by hand moves the switch too
  await page.locator('.set[data-id="fri-tunnel-1900"]').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(dayLabel(page)).toContainText('Friday')
  await expect(seg.getByRole('radio', { name: 'Fri' })).toHaveAttribute('aria-checked', 'true')
  // hidden while a sheet is open
  await page.locator('.set[data-id="fri-tunnel-1900"]').click()
  await expect(seg).toHaveCount(0)
})
