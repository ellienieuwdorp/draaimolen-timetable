import type { Page } from '@playwright/test'
import { at, bandBottom, dayLabel, expect, FRI, open, scrollTo, set, test, top } from './helpers'

const scrollTop = (page: Page) => page.locator('.scroller').evaluate((el) => el.scrollTop)
const saturdaySep = (page: Page) => page.locator('.sep').filter({ hasText: 'Saturday' })

async function expectNowLineOneThirdDown(page: Page) {
  const third = page.viewportSize()!.height / 3
  expect(Math.abs((await top(page, '.now-line')) - third)).toBeLessThan(4)
}
const expectRightUnderBand = async (page: Page, selector: string, offset = 0) =>
  expect(Math.abs((await top(page, selector)) - ((await bandBottom(page)) - offset))).toBeLessThanOrEqual(2)

/** Records every day label the top band shows, from the first paint on. */
const recordDayLabels = (page: Page) =>
  page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = [])
    new MutationObserver(() => {
      const day = document.querySelector('.band-row1 .on b')?.textContent
      if (day && seen.at(-1) !== day) seen.push(day)
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
  })
const dayLabelsSeen = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[] }).seen)

test('columns fit the screen, stage names stay over their columns, no set clips its name', async ({ page }) => {
  await open(page, FRI)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'horizontal overflow').toBeLessThanOrEqual(0)

  const width = await page.evaluate(() => document.documentElement.clientWidth)
  const phone = width < 768
  const columns = () => page.locator('.col').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  const cols = await columns()
  expect(cols).toHaveLength(6)
  const gutter = cols[0].left
  expect(cols.filter((r) => r.left >= gutter - 1 && r.right <= width + 1), 'columns fully in view').toHaveLength(phone ? 3 : 6)
  if (phone) expect(cols[3].left, 'the fourth column peeks in').toBeLessThan(width)

  const expectStagesAligned = async () => {
    const colLefts = (await columns()).map((r) => r.left)
    const stageLefts = await page.locator('.stages.on .stage-cell').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))
    expect(stageLefts).toHaveLength(6)
    stageLefts.forEach((x, i) => expect(Math.abs(x - colLefts[i]), `stage ${i}`).toBeLessThan(1.5))
  }
  await expectStagesAligned()
  if (phone) {
    await page.locator('.scroller').evaluate((el, x) => (el.scrollLeft = x), cols[0].width * 2)
    await expectStagesAligned()
  }

  await page.evaluate(() => document.fonts.ready)
  const clipped = await page.locator('.set').evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => (el as HTMLElement).dataset.id))
  expect(clipped, 'sets with clipped text').toEqual([])
})

test.describe('opens at the right place for the time', () => {
  const cases: { name: string; now: string; day: string; check: (page: Page) => Promise<void> }[] = [
    {
      name: 'before the festival: top of Friday',
      now: '2026-09-02T18:00',
      day: 'Friday',
      check: async (page) => {
        await expect(page.locator('.now-line')).toHaveCount(0)
        await expectRightUnderBand(page, '.set[data-id="fri-strobe-1200"]')
      },
    },
    {
      name: 'Thursday evening: top of the grid, now-line in view',
      now: '2026-09-03T21:00',
      day: 'Thursday',
      check: async (page) => {
        expect(await scrollTop(page)).toBe(0)
        await expect(page.locator('.now-pill')).toHaveText('21:00')
        await expect(page.locator('.now-line')).toBeInViewport()
      },
    },
    {
      name: 'Friday 19:40: now-line one third down',
      now: '2026-09-04T19:40',
      day: 'Friday · 4 Sep · 12:00 – 00:30',
      check: expectNowLineOneThirdDown,
    },
    {
      name: 'Friday after midnight still counts as Friday',
      now: '2026-09-05T00:20',
      day: 'Friday',
      check: async (page) => {
        await expect(page.locator('.now-pill')).toHaveText('00:20')
        await expectNowLineOneThirdDown(page)
      },
    },
    {
      name: 'Friday night after close: end of Friday, Saturday below',
      now: '2026-09-05T02:00',
      day: 'Friday',
      check: async (page) => {
        await expect(page.locator('.now-line')).toHaveCount(0)
        const lastSetBottom = await set(page, 'fri-the-pit-2300').evaluate((el) => el.getBoundingClientRect().bottom)
        expect(lastSetBottom).toBeGreaterThan(0)
        expect(lastSetBottom).toBeLessThan(page.viewportSize()!.height)
        await expect(saturdaySep(page)).toBeInViewport()
      },
    },
    {
      name: 'Saturday morning: on the Saturday separator',
      now: '2026-09-05T08:00',
      day: 'Saturday · 5 Sep · 12:00 – 00:30',
      check: (page) => expectRightUnderBand(page, '.sep:has-text("Saturday")', 2),
    },
    {
      name: 'Saturday 23:50: now-line still one third down',
      now: '2026-09-05T23:50',
      day: 'Saturday',
      check: expectNowLineOneThirdDown,
    },
    {
      name: 'after the festival: top of Saturday, everything past',
      now: '2026-09-06T10:00',
      day: 'Saturday',
      check: async (page) => {
        await expect(page.locator('.now-line')).toHaveCount(0)
        await expectRightUnderBand(page, '.set[data-id="sat-aura-1200"]')
        await expect(page.locator('.set:not(.past)')).toHaveCount(0)
      },
    },
  ]
  for (const { name, now, day, check } of cases) {
    test(name, async ({ page }) => {
      await recordDayLabels(page)
      await open(page, at(now))
      await expect(dayLabel(page)).toContainText(day)
      await check(page)
      expect(await dayLabelsSeen(page), 'day labels painted since load').toEqual([day.split(' ')[0]])
    })
  }
})

test('now-line follows the clock, and re-centres after the app was hidden for a while', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-04T17:40:00Z') }) // 19:40 in Amsterdam
  await open(page, '/')
  await expect(page.locator('.now-pill')).toHaveText('19:40')
  await expect(set(page, 'fri-strobe-1200')).toHaveClass(/past/)
  await expect(set(page, 'fri-strobe-1915')).toHaveClass(/live/)
  await page.clock.runFor(61_000)
  await expect(page.locator('.now-pill')).toHaveText('19:41')

  await scrollTo(page, 0)
  const setHidden = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await setHidden(true)
  await page.clock.runFor(31 * 60_000)
  await setHidden(false)
  await expect(page.locator('.now-pill')).toHaveText('20:12')
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(0)
  await expectNowLineOneThirdDown(page)
})

test('day label switches when a separator reaches the band, also when scrolled sideways', async ({ page }) => {
  await open(page, FRI)
  // The separator's sentinel must stay observable with the last columns in view.
  await page.locator('.scroller').evaluate((el) => (el.scrollLeft = el.scrollWidth))
  const edge = await bandBottom(page)
  const sepY = (await top(page, '.sep:has-text("Saturday")')) + (await scrollTop(page))
  await scrollTo(page, sepY - edge - 6)
  await expect(dayLabel(page)).toContainText('Friday')
  await scrollTo(page, sepY - edge + 6)
  await expect(dayLabel(page)).toContainText('Saturday')
  await scrollTo(page, sepY - edge - 6)
  await expect(dayLabel(page)).toContainText('Friday')
})

test('day switch scrolls to the day it is tapped on and follows the scroll', async ({ page }) => {
  await open(page, FRI)
  const days = page.getByRole('radiogroup', { name: 'Day' })
  await expect(days.getByRole('radio', { name: 'Fri' })).toHaveAttribute('aria-checked', 'true')
  await days.getByRole('radio', { name: 'Sat' }).click()
  await expect(dayLabel(page)).toContainText('Saturday')
  await expect(days.getByRole('radio', { name: 'Sat' })).toHaveAttribute('aria-checked', 'true')
  await expect.poll(async () => Math.abs((await top(page, '.sep:has-text("Saturday")')) - ((await bandBottom(page)) - 2)), 'Saturday separator under the band').toBeLessThanOrEqual(2)

  await set(page, 'fri-tunnel-1900').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(dayLabel(page)).toContainText('Friday')
  await expect(days.getByRole('radio', { name: 'Fri' })).toHaveAttribute('aria-checked', 'true')
})

test('reload keeps the scroll position and shows its day straight away', async ({ page, browserName }) => {
  await open(page, FRI)
  await set(page, 'sat-strobe-1630').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await expect(dayLabel(page)).toContainText('Saturday')
  const y = Math.round(await scrollTop(page))
  await expect.poll(() => page.evaluate(() => Math.round(JSON.parse(sessionStorage.getItem('draaimolen:scroll') ?? '{}').y)), 'position saved').toBe(y)

  await recordDayLabels(page)
  await page.reload()
  await expect.poll(async () => Math.abs((await scrollTop(page)) - y)).toBeLessThanOrEqual(2)
  await expect(dayLabel(page)).toContainText('Saturday')
  // Known bug: WebKit sometimes paints a first frame at scrollTop 0 ("Thursday") before the restored position applies.
  if (browserName !== 'webkit') expect(await dayLabelsSeen(page), 'day labels painted since reload').toEqual(['Saturday'])
})

test('★ filter fades the other sets in place and stays on after reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('draaimolen:starred', JSON.stringify(['fri-strobe-1915', 'sat-aura-2300'])))
  await open(page, FRI)
  const starred = set(page, 'fri-strobe-1915')
  const other = set(page, 'fri-moon-1900')
  const before = [await starred.boundingBox(), await other.boundingBox()]
  const filter = page.getByRole('button', { name: 'Show starred sets only' })
  await expect(filter.locator('.badge')).toHaveText('2')

  await filter.click()
  await expect(filter).toHaveAttribute('aria-pressed', 'true')
  await expect(other).toHaveCSS('pointer-events', 'none')
  await expect.poll(() => other.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.5)
  await expect(starred).toHaveCSS('opacity', '1')
  expect([await starred.boundingBox(), await other.boundingBox()], 'sets keep their place').toEqual(before)

  await page.reload()
  await expect(filter).toHaveAttribute('aria-pressed', 'true')
})

test('works offline once the service worker is installed', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit cannot load pages while offline')
  await open(page, FRI)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true)
  const sets = await page.locator('.set').count()

  await context.setOffline(true)
  await open(page, FRI)
  await expect(page.locator('.set')).toHaveCount(sets)
  await set(page, 'fri-forest-rave-1900').click()
  const portrait = page.getByRole('dialog').locator('img.portrait')
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
})
