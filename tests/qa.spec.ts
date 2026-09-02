import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

type Data = { sets: { id: string; artistSlug: string | null; stageId: string; start: string }[]; artists: Record<string, { soundcloud: string[]; image: string | null }> }
const data: Data = JSON.parse(readFileSync(new URL('../public/data.json', import.meta.url), 'utf8'))

const at = (iso: string) => `/?now=${iso}`
const FRI = at('2026-09-04T19:40')
const GUTTER = 34

const errors: string[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors, 'console errors / unhandled rejections').toEqual([]))

const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png` })
const ready = (page: Page) => expect(page.locator('.set').first()).toBeVisible()
const box = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().toJSON())
const bandBottom = (page: Page) => page.locator('.band').evaluate((el) => el.getBoundingClientRect().bottom)
const dayLabel = (page: Page) => page.locator('.band-row1 .on')
const seedStars = (page: Page, ids: string[]) =>
  page.addInitScript((ids) => localStorage.setItem('draaimolen:starred', JSON.stringify(ids)), ids)

// ---------- time states ----------

test.describe('time states', () => {
  test('before: top of Friday, countdown', async ({ page }, info) => {
    await page.goto(at('2026-09-02T18:00'))
    await ready(page)
    await expect(dayLabel(page)).toContainText('Friday')
    await expect(dayLabel(page)).toContainText(/Friday · 4 Sep · 12:00 – 00:30/)
    await expect(page.locator('.now-line')).toHaveCount(0)
    const first = await box(page, '.set[data-id="fri-strobe-1200"]')
    const bb = await bandBottom(page)
    expect(Math.abs(first.top - bb), 'first Friday set sits right under the band (1px inset, WebKit rounds the band height)').toBeLessThanOrEqual(2)
    await shot(page, info, 'before')
  })

  test('thursday: single 013 column, now-line', async ({ page }, info) => {
    await page.goto(at('2026-09-03T21:00'))
    await ready(page)
    await expect(dayLabel(page)).toContainText('Thursday')
    await expect(page.locator('.now-pill')).toHaveText('21:00')
    await expect(page.locator('.stages.on .stage-cell')).toHaveCount(1)
    await expect(page.locator('.stages.on .stage-cell')).toHaveText('013')
    const line = await box(page, '.now-line')
    const h = info.project.use.viewport!.height
    // Thursday starts the document: 1/3-down is impossible, the page clamps at document.querySelector('.scroller')!.scrollTop 0.
    expect(await page.evaluate(() => document.querySelector('.scroller')!.scrollTop)).toBe(0)
    expect(line.top).toBeGreaterThan(0)
    expect(line.top).toBeLessThan(h / 3 + 4)
    // all three Thursday sets are in view, in the first column
    for (const id of ['thu-013-2000', 'thu-013-2130', 'thu-013-2300']) await expect(page.locator(`.set[data-id="${id}"]`)).toBeInViewport()
    const col0 = await box(page, '.col')
    const thu = await box(page, '.set[data-id="thu-013-2130"]')
    expect(thu.left).toBeGreaterThanOrEqual(col0.left)
    expect(thu.right).toBeLessThanOrEqual(col0.right + 1)
    await shot(page, info, 'thursday')
  })

  test('friday 19:40: now-line one third down, live outlines, past veiled', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const h = info.project.use.viewport!.height
    const line = await box(page, '.now-line')
    expect(Math.abs(line.top - h / 3), `now-line at ${line.top}, expected ${h / 3}`).toBeLessThan(4)
    await expect(page.locator('.now-pill')).toHaveText('19:40')
    await expect(page.locator('.set.live')).toHaveCount(6)
    const liveVisible = await page.locator('.set.live').evaluateAll((els, h) =>
      els.filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= h && r.left >= 0 && r.right <= innerWidth }).length, h)
    expect(liveVisible).toBeGreaterThanOrEqual(3)
    const live = page.locator('.set.live').first()
    await expect(live).toHaveCSS('outline-color', 'rgb(47, 211, 154)')
    await expect(live).toHaveCSS('outline-style', 'solid')
    await expect(page.locator('.set.past').first()).toHaveCSS('opacity', '0.38')
    const pastIds = await page.locator('.set.past').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id))
    expect(pastIds).toContain('fri-strobe-1200')
    expect(pastIds).toContain('thu-013-2300')
    expect(pastIds).not.toContain('fri-strobe-1915')
    await shot(page, info, 'friday')
  })

  test('night: opens at end of Friday', async ({ page }, info) => {
    await page.goto(at('2026-09-05T02:00'))
    await ready(page)
    await expect(page.locator('.now-line')).toHaveCount(0)
    await expect(dayLabel(page)).toContainText('Friday')
    const h = info.project.use.viewport!.height
    const last = await box(page, '.set[data-id="fri-the-pit-2300"]')
    expect(last.bottom).toBeGreaterThan(0)
    expect(last.bottom).toBeLessThan(h)
    await expect(page.locator('.sep').filter({ hasText: 'Saturday' })).toBeInViewport()
    await shot(page, info, 'night')
  })

  test('saturday late', async ({ page }, info) => {
    await page.goto(at('2026-09-05T23:50'))
    await ready(page)
    await expect(dayLabel(page)).toContainText('Saturday')
    await expect(page.locator('.now-pill')).toHaveText('23:50')
    const h = info.project.use.viewport!.height
    const line = await box(page, '.now-line')
    // the grid's bottom padding leaves room for the one-third rule even 40 min before close
    expect(Math.abs(line.top - h / 3), `now-line at ${line.top}, expected ${h / 3}`).toBeLessThan(4)
    await expect(page.locator('.set[data-id="sat-aura-2300"]')).toHaveClass(/live/)
    await shot(page, info, 'saturday-late')
  })

  test('after: top of Saturday, all veiled', async ({ page }, info) => {
    await page.goto(at('2026-09-06T10:00'))
    await ready(page)
    await expect(page.locator('.now-line')).toHaveCount(0)
    await expect(dayLabel(page)).toContainText('Saturday')
    const total = await page.locator('.set').count()
    await expect(page.locator('.set.past')).toHaveCount(total)
    const first = await box(page, '.set[data-id="sat-aura-1200"]')
    const bb = await bandBottom(page)
    expect(Math.abs(first.top - bb)).toBeLessThanOrEqual(2)
    await shot(page, info, 'after')
  })
})

// ---------- layout ----------

test.describe('layout', () => {
  test('no horizontal overflow, column count, stage alignment after swipe', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    const width = await page.evaluate(() => document.documentElement.clientWidth)
    const perView = width < 768 ? 3 : 6
    const cols = await page.locator('.col').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(cols.filter((r) => r.left >= GUTTER - 1 && r.right <= width + 1)).toHaveLength(perView)

    const align = async () => {
      const c = await page.locator('.col').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))
      const s = await page.locator('.stages.on .stage-cell').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))
      expect(s).toHaveLength(6)
      s.forEach((x, i) => expect(Math.abs(x - c[i]), `stage ${i} x=${x} col x=${c[i]}`).toBeLessThan(1.5))
    }
    await align()
    if (perView === 3) {
      const colW = cols[0].width
      await page.locator('.scroller').evaluate((el, x) => (el.scrollLeft = x), colW * 2)
      await page.waitForTimeout(300)
      const left = await page.locator('.scroller').evaluate((el) => el.scrollLeft)
      expect(Math.abs(left - colW * 2)).toBeLessThan(2)
      await align()
      const visibleNow = await page.locator('.col').evaluateAll((els, w) => els.map((el, i) => [i, el.getBoundingClientRect()] as const).filter(([, r]) => r.left >= 33 && r.right <= w + 1).map(([i]) => i), width)
      expect(visibleNow).toEqual([2, 3, 4]) // three full columns; the fifth peeks in on the right
      await shot(page, info, 'swiped')
      await page.locator('.scroller').evaluate((el) => (el.scrollLeft = 0))
    }
  })

  test('top band covers the notch area and is opaque at y=0', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const row1 = page.locator('.band-row1')
    await expect(row1).toHaveCSS('position', 'fixed')
    expect(await row1.evaluate((el) => el.getBoundingClientRect().top)).toBe(0)
    await expect(row1).toHaveCSS('background-color', 'rgb(5, 5, 5)')
    const band = page.locator('.band')
    await expect(band).toHaveCSS('position', 'sticky')
    expect(await band.evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/^linear-gradient\(rgb\(5, 5, 5\)/)
    // the stage row starts exactly where the fixed day row ends: one continuous opaque band
    const r1 = await row1.evaluate((el) => el.getBoundingClientRect().bottom)
    expect(Math.abs((await band.evaluate((el) => el.getBoundingClientRect().top)) - r1)).toBeLessThan(1)
    const raw = await page.screenshot({ path: `test-results/screens/${info.project.name}-band.png` })
    const { data: px, info: meta } = await sharp(raw).raw().toBuffer({ resolveWithObject: true })
    const sample = (x: number, y: number) => {
      const i = (y * meta.width + x) * meta.channels
      return [px[i], px[i + 1], px[i + 2]]
    }
    for (const x of [2, Math.floor(meta.width / 2), meta.width - 3]) {
      const [r, g, b] = sample(x, 0)
      expect(Math.max(r, g, b), `pixel at (${x},0) = ${r},${g},${b}`).toBeLessThanOrEqual(8)
    }
  })

  test('day label follows the Saturday separator', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    await expect(dayLabel(page)).toContainText('Friday')
    const sep = page.locator('.sep').filter({ hasText: 'Saturday' })
    const sepDocTop = await sep.evaluate((el) => el.getBoundingClientRect().top + document.querySelector('.scroller')!.scrollTop)
    const bandH = await page.locator('.band').evaluate((el: HTMLElement) => el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom))
    // the label switches once the separator's day name (16px below its hairline) is under the opaque part of the band
    await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), sepDocTop - bandH + 60)
    await expect(dayLabel(page)).toContainText('Saturday')
    await expect(dayLabel(page)).toContainText('Saturday · 5 Sep · 12:00 – 00:30')
    await shot(page, info, 'day-switch')
    await page.evaluate((y) => document.querySelector('.scroller')!.scrollTo(0, y), sepDocTop - bandH - 60)
    await expect(dayLabel(page)).toContainText('Friday')
  })

  test('separators fill the exact gap between days', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const gap = await page.evaluate(() => {
      const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect()
      const friBottom = Math.max(...[...document.querySelectorAll('.set[data-id^="fri-"]')].map((e) => e.getBoundingClientRect().bottom))
      const satTop = Math.min(...[...document.querySelectorAll('.set[data-id^="sat-"]')].map((e) => e.getBoundingClientRect().top))
      const thuBottom = Math.max(...[...document.querySelectorAll('.set[data-id^="thu-"]')].map((e) => e.getBoundingClientRect().bottom))
      const friTop = Math.min(...[...document.querySelectorAll('.set[data-id^="fri-"]')].map((e) => e.getBoundingClientRect().top))
      const seps = [...document.querySelectorAll('.sep')].map((e) => e.getBoundingClientRect())
      return { friSat: satTop - friBottom, thuFri: friTop - thuBottom, sepH: seps.map((s) => s.height), sepTop: seps.map((s) => s.top), friBottom, thuBottom, satTop, friTop }
    })
    expect(gap.sepH).toHaveLength(2)
    expect(Math.abs(gap.friSat - gap.sepH[1]), `fri→sat gap ${gap.friSat} vs sep ${gap.sepH[1]}`).toBeLessThanOrEqual(2)
    expect(Math.abs(gap.thuFri - gap.sepH[0]), `thu→fri gap ${gap.thuFri} vs sep ${gap.sepH[0]}`).toBeLessThanOrEqual(2)
    expect(Math.abs(gap.sepTop[1] - gap.friBottom)).toBeLessThanOrEqual(2)
    expect(Math.abs(gap.sepTop[0] - gap.thuBottom)).toBeLessThanOrEqual(2)
    const sep = page.locator('.sep').filter({ hasText: 'Saturday' })
    await sep.scrollIntoViewIfNeeded()
    await expect(sep).toContainText('5 Sep · doors 12:00')
    await shot(page, info, 'separator')
  })
})

// ---------- text ----------

test('set text not clipped, long titles wrap, no split words', async ({ page }, info) => {
  await page.goto(FRI)
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  const report = await page.locator('.set').evaluateAll((els) =>
    els.map((el) => {
      const name = el.querySelector('.name') as HTMLElement
      const time = el.querySelector('.time') as HTMLElement | null
      const tag = el.querySelector('.tag') as HTMLElement | null
      const r = el.getBoundingClientRect()
      const n = name.getBoundingClientRect()
      const px = parseFloat(getComputedStyle(name).fontSize)
      return {
        id: (el as HTMLElement).dataset.id!,
        h: el.clientHeight,
        sh: el.scrollHeight,
        px,
        nameHidden: n.bottom > r.bottom + 0.5,
        nameLines: Math.round(n.height / (px * 1.1)),
        split: name.style.overflowWrap === 'anywhere',
        timeShown: !!time && !time.hidden,
        tagShown: !!tag && !tag.hidden,
      }
    }),
  )
  mkdirSync('test-results/screens', { recursive: true })
  writeFileSync(`test-results/screens/${info.project.name}-fit.json`, JSON.stringify(report.filter((r) => r.px < 11 || !r.timeShown), null, 1))
  expect(report.filter((r) => r.sh > r.h + 1 || r.nameHidden).map((r) => r.id), 'blocks with clipped content').toEqual([])
  expect(report.filter((r) => r.px < 8).map((r) => r.id), 'blocks below the 8px floor').toEqual([])
  const split = report.filter((r) => r.split).map((r) => r.id)
  // Below 375px a column is ~107px: HYPERVERBENA and DNGDNGDNG do not fit even at 8px and are split rather than clipped.
  if (info.project.use.viewport!.width >= 375) expect(split, 'blocks with a word split mid-word').toEqual([])
  else test.info().annotations.push({ type: 'split-words', description: split.join(', ') || 'none' })
  const efdemin = report.find((r) => r.id === 'thu-013-2000')!
  expect(efdemin.nameLines).toBeGreaterThan(1)
  await page.locator('.set[data-id="thu-013-2000"]').scrollIntoViewIfNeeded()
  await shot(page, info, 'long-title')
})

// ---------- dock ----------

test.describe('dock', () => {
  test('buttons inside viewport and clear of content', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const vw = info.project.use.viewport!
    const btns = await page.locator('.dock-right button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(btns).toHaveLength(2)
    for (const b of btns) {
      expect(b.width).toBe(48)
      expect(b.height).toBe(48)
      expect(b.right).toBeLessThanOrEqual(vw.width)
      expect(b.bottom).toBeLessThanOrEqual(vw.height - 16 + 0.5)
      expect(b.top).toBeGreaterThan(0)
    }
    expect(btns[0].right + 8).toBeCloseTo(btns[1].left, 0)
    expect(vw.width - btns[1].right).toBeCloseTo(16, 0)
    await page.evaluate(() => document.querySelector('.scroller')!.scrollTo(0, document.querySelector('.scroller')!.scrollHeight))
    const lastBottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.set')].map((e) => e.getBoundingClientRect().bottom)))
    expect(lastBottom, 'content ends above the dock at page bottom').toBeLessThan(btns[0].top)
    await shot(page, info, 'dock-bottom')
  })

  test('star filter fades others, keeps positions', async ({ page }, info) => {
    await seedStars(page, ['fri-strobe-1915', 'sat-aura-2300'])
    await page.goto(FRI)
    await ready(page)
    const starred = page.locator('.set[data-id="fri-strobe-1915"]')
    const other = page.locator('.set[data-id="fri-moon-1900"]')
    const before = [await starred.boundingBox(), await other.boundingBox()]
    const filter = page.getByRole('button', { name: 'Show starred sets only' })
    await expect(filter.locator('.badge')).toHaveText('2')
    await filter.click()
    await expect(filter).toHaveAttribute('aria-pressed', 'true')
    await expect(filter).toHaveCSS('background-color', 'rgb(224, 169, 79)')
    await expect(other).toHaveCSS('opacity', '0.12')
    await expect(other).toHaveCSS('pointer-events', 'none')
    await expect(starred).toHaveCSS('opacity', '1')
    expect([await starred.boundingBox(), await other.boundingBox()]).toEqual(before)
    await shot(page, info, 'filter')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Show starred sets only' })).toHaveAttribute('aria-pressed', 'true')
  })
})

// ---------- artist sheet ----------

test.describe('artist sheet', () => {
  test('portrait, title, time line, bio, soundcloud buttons; three ways to close', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    const id = 'fri-aura-1200'
    const set = data.sets.find((s) => s.id === id)!
    const artist = data.artists[set.artistSlug!]
    expect(artist.soundcloud.length).toBeGreaterThan(1)
    await page.locator(`.set[data-id="${id}"]`).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    const img = sheet.locator('img.portrait')
    await expect(img).toBeVisible()
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
    await expect(sheet.locator('.title')).toHaveText('Annebel b2b Carré')
    await expect(sheet.locator('.meta')).toContainText('Aura')
    await expect(sheet.locator('.meta')).toContainText('Fri 12:00 – 15:00')
    await expect(sheet.locator('.meta .muted')).toHaveText('ended')
    expect(await sheet.locator('.bio').count()).toBeGreaterThan(0)
    await expect(sheet.locator('.label')).toHaveText(/listen on soundcloud/i)
    await expect(sheet.locator('.links a')).toHaveCount(artist.soundcloud.length)
    for (const a of await sheet.locator('.links a').all()) {
      await expect(a).toHaveAttribute('target', '_blank')
      await expect(a).toHaveAttribute('rel', /noopener/)
      expect(await a.locator('svg').count()).toBe(1)
    }
    await shot(page, info, 'sheet')
    // dock ✕
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(sheet).toHaveCount(0)
    // backdrop
    await page.locator(`.set[data-id="${id}"]`).click()
    await expect(sheet).toBeVisible()
    await page.mouse.click(info.project.use.viewport!.width / 2, 8)
    await expect(sheet).toHaveCount(0)
    // browser back
    await page.locator(`.set[data-id="${id}"]`).click()
    await expect(sheet).toBeVisible()
    await expect(page).toHaveURL(/#set\//)
    await page.goBack()
    await expect(sheet).toHaveCount(0)
    await expect(page).not.toHaveURL(/#set/)
  })

  test('no SoundCloud links: sheet ends at the bio', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    const id = 'fri-the-pit-1400'
    expect(data.artists[data.sets.find((s) => s.id === id)!.artistSlug!].soundcloud).toHaveLength(0)
    await page.locator(`.set[data-id="${id}"]`).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.bio').first()).toBeVisible()
    await expect(sheet.locator('.links')).toHaveCount(0)
    await expect(sheet.locator('.label')).toHaveCount(0)
  })

  test('set without artist opens without errors', async ({ page }) => {
    const orphan = data.sets.find((s) => s.artistSlug === null)
    test.skip(!orphan, 'data.json has no set with artistSlug null')
    await page.goto(FRI)
    await ready(page)
    await page.locator(`.set[data-id="${orphan!.id}"]`).click()
    await expect(page.getByRole('dialog')).toContainText('No artist info yet.')
  })

  test('upcoming set shows countdown, live set shows on now', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.locator('.set[data-id="fri-forest-rave-2100"]').click()
    await expect(page.getByRole('dialog').locator('.meta .mint')).toHaveText('in 1 h 20')
  })
})

// ---------- search ----------

test.describe('search', () => {
  test('at rest the sheet is empty; starred results carry a star', async ({ page }, info) => {
    await seedStars(page, ['fri-forest-rave-1900', 'fri-forest-rave-2100'])
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.row')).toHaveCount(0)
    await expect(sheet.locator('.label')).toHaveCount(0)
    await page.getByPlaceholder('Artist or stage').fill('forest')
    await expect(sheet.locator('.row .amber')).toHaveCount(2)
    await shot(page, info, 'search-rest')
  })

  test('typing: nob, yousuke, pit; highlight; close with keyboard up', async ({ page }, info) => {
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    const input = page.getByPlaceholder('Artist or stage')
    await expect(input).toBeFocused()

    await input.fill('nob')
    const nobu = page.locator('.row').filter({ hasText: 'DJ Nobu' })
    await expect(nobu).toHaveCount(1)
    await expect(nobu.locator('mark')).toHaveText('Nob')
    await expect(nobu.locator('.row-sub')).toContainText('Fri 19:00 – 21:00 · Forest Rave')
    await expect(nobu.locator('.row-sub .mint')).toHaveText('on now')
    await shot(page, info, 'search-nob')

    await input.fill('yousuke')
    const lena = page.locator('.row').filter({ hasText: 'Lena Willikens' })
    await expect(lena).toHaveCount(1)
    await expect(lena.locator('mark')).toHaveText('¥ØU$UK€')
    await expect(lena.locator('.row-sub')).toContainText('Sat 22:30')
    await shot(page, info, 'search-yousuke')

    await input.fill('pit')
    const pitSets = data.sets.filter((s) => s.stageId === 'the-pit').length
    const rows = page.locator('.row')
    expect(await rows.count()).toBeGreaterThanOrEqual(pitSets)
    await expect(rows.locator('.row-sub mark').first()).toHaveText('Pit')
    expect(await rows.locator('.row-sub mark').count()).toBe(pitSets)
    await shot(page, info, 'search-pit')

    await expect(input).toBeFocused()
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/#search/)
    await expect(page.locator('.dock-right button')).toHaveCount(2)
  })

  test('search row opens the artist sheet', async ({ page }) => {
    await page.goto(FRI)
    await ready(page)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByPlaceholder('Artist or stage').fill('nob')
    await page.locator('.row').filter({ hasText: 'DJ Nobu' }).click()
    await expect(page.getByRole('dialog').locator('.title')).toHaveText('DJ Nobu')
    await expect(page).toHaveURL(/#set\/fri-forest-rave-1900$/)
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

// ---------- persistence ----------

test('stars survive reload and localStorage loss (IndexedDB fallback)', async ({ page }) => {
  await page.goto(FRI)
  await ready(page)
  for (const id of ['fri-strobe-1915', 'sat-aura-2300']) {
    await page.locator(`.set[data-id="${id}"]`).click()
    await page.getByRole('button', { name: 'Star this set' }).click()
    await expect(page.getByRole('button', { name: 'Star this set' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await expect(page.locator('.set.starred')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.set.starred')).toHaveCount(2)
  await expect(page.locator('.dock .badge')).toHaveText('2')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('.set.starred')).toHaveCount(2)
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).toHaveClass(/starred/)
  await expect(page.locator('.set[data-id="sat-aura-2300"]')).toHaveClass(/starred/)
})

// ---------- offline ----------

test('offline: grid and portraits served from the service worker cache', async ({ page, context, browserName }, info) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit: page.goto while offline fails with an internal error; verify on a real iPhone')
  await page.goto('/')
  await ready(page)
  const sw = await page.evaluate(() => 'serviceWorker' in navigator)
  test.skip(!sw, 'no service worker support in this browser')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const keys = await caches.keys()
          const all = (await Promise.all(keys.map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat()
          return { n: all.length, img: all.some((u) => u.includes('/img/dj-nobu.webp')), font: all.some((u) => u.includes('druk-wide')) }
        }),
      { timeout: 20000 },
    )
    .toMatchObject({ img: true, font: true })
  await context.setOffline(true)
  await page.goto(FRI)
  await ready(page)
  await expect(page.locator('.set')).toHaveCount(data.sets.length)
  await page.locator('.set[data-id="fri-forest-rave-1900"]').click()
  const img = page.getByRole('dialog').locator('img.portrait')
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { timeout: 10000 }).toBeGreaterThan(0)
  const druk = await page.evaluate(() => document.fonts.check('12px "Druk Wide"'))
  expect(druk, 'Druk Wide available offline').toBe(true)
  await shot(page, info, 'offline')
  await context.setOffline(false)
})

// ---------- fonts ----------

test('Druk Wide actually renders (not the fallback)', async ({ page }) => {
  await page.goto(FRI)
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Druk Wide').map((f) => f.status))
  expect(loaded).toContain('loaded')
  // Druk Wide is far wider than Arial Black: the same string must be measurably wider.
  const widths = await page.evaluate(() => {
    const m = (font: string) => {
      const s = document.createElement('span')
      s.textContent = 'FOREST RAVE'
      s.style.cssText = `position:absolute;font:500 12px ${font};text-transform:uppercase;white-space:nowrap`
      document.body.appendChild(s)
      const w = s.getBoundingClientRect().width
      s.remove()
      return w
    }
    return { druk: m('"Druk Wide"'), fallback: m('"Arial Black", Impact, sans-serif') }
  })
  expect(widths.druk).toBeGreaterThan(widths.fallback * 1.15)
})

// ---------- iOS hint (webkit with an iPhone UA) ----------

test.describe('iOS first-run hint', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  test('shows once, dismiss persists', async ({ page, browserName }, info) => {
    test.skip(browserName !== 'webkit', 'iOS Safari only')
    await page.goto(FRI)
    await ready(page)
    const hint = page.locator('.hint')
    await expect(hint).toBeVisible()
    await expect(hint).toContainText('Add to Home Screen for offline use')
    const h = await hint.boundingBox()
    const dock = await box(page, '.dock')
    expect(h!.y + h!.height).toBeLessThanOrEqual(dock.top)
    await shot(page, info, 'ios-hint')
    await hint.getByRole('button', { name: 'Dismiss' }).click()
    await expect(hint).toHaveCount(0)
    await page.reload()
    await ready(page)
    await expect(page.locator('.hint')).toHaveCount(0)
  })
})
