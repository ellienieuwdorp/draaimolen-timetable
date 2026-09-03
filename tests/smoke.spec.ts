import { expect, test, type Page } from '@playwright/test'

const NOW = '/?now=2026-09-04T19:40'
const GUTTER = 34

const errors: string[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors, 'console errors').toEqual([]))

const clientWidth = (page: Page) => page.evaluate(() => document.documentElement.clientWidth)

test('grid layout, columns and now-line', async ({ page }, info) => {
  await page.goto(NOW)
  await expect(page.locator('.set').first()).toBeVisible()

  const overflow = await page.evaluate(() => document.scrollingElement!.scrollWidth - innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  const width = await clientWidth(page)
  const cols = await page.locator('.col').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))
  expect(cols).toHaveLength(6)
  const n = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--n')))
  expect(n).toBe(width < 768 ? 3.15 : 6)
  expect(Math.abs(cols[0].width - (width - GUTTER) / n)).toBeLessThan(1.5)
  const visible = cols.filter((r) => r.left >= GUTTER - 1 && r.right <= width + 1)
  expect(visible).toHaveLength(Math.floor(n))
  if (n < 6) expect(cols[3].left).toBeLessThan(width) // the fourth column peeks in: the hint that there are more stages

  const line = await page.locator('.now-line').boundingBox()
  expect(line).not.toBeNull()
  expect(line!.y).toBeGreaterThan(0)
  expect(line!.y).toBeLessThan(info.project.use.viewport!.height)
  await expect(page.locator('.now-pill')).toHaveText('19:40')
  await expect(page.locator('.band-row1 .on')).toContainText('Friday')

  await page.screenshot({ path: `test-results/screens/${info.project.name}.png` })
})

test('set opens the artist sheet, dock closes it', async ({ page }) => {
  await page.goto(NOW)
  const block = page.locator('.set[data-id="fri-strobe-1915"]')
  await block.click()
  await expect(page).toHaveURL(/#set\/fri-strobe-1915$/)
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('.title')).toHaveText("Angel D'lite b2b Kim Ann Foxman")
  await expect(sheet.locator('.meta')).toContainText('on now')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).not.toHaveURL(/#set/)
})

test('star toggles and survives reload', async ({ page }) => {
  await page.goto(NOW)
  await page.locator('.set[data-id="fri-strobe-1915"]').click()
  const star = page.getByRole('button', { name: 'Star this set' })
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Star this set' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).toHaveClass(/starred/)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('.dock .badge')).toHaveText('1')
  await page.getByRole('button', { name: 'Star this set' }).waitFor({ state: 'hidden' })
  await page.locator('.set[data-id="fri-strobe-1915"]').click()
  await page.getByRole('button', { name: 'Star this set' }).click()
  await expect(page.locator('.set[data-id="fri-strobe-1915"]')).not.toHaveClass(/starred/)
})

test('search finds Objekt with stage and time', async ({ page }) => {
  await page.goto(NOW)
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page.getByPlaceholder('Artist or stage')).toBeFocused()
  await expect(page.locator('.sheet.open .row')).toHaveCount(0) // nothing at rest: the sheet is search only
  await page.getByPlaceholder('Artist or stage').fill('obj')
  const row = page.locator('.row').filter({ hasText: 'Eris Drew b2b Objekt' })
  await expect(row).toHaveCount(1)
  await expect(row.locator('mark')).toHaveText('Obj')
  await expect(row.locator('.row-sub')).toContainText('Fri 21:00 – 23:00 · Forest Rave · in 1 h 20')
  await row.click()
  await expect(page.getByRole('dialog').locator('.title')).toHaveText('Eris Drew b2b Objekt')
})

test('help ring opens the about sheet with the maker links', async ({ page }) => {
  await page.goto(NOW)
  const help = page.getByRole('button', { name: 'About this app' })
  const day = await page.locator('.band-row1 .on b').boundingBox()
  const ring = await help.locator('svg').boundingBox()
  expect(Math.abs(ring!.y + ring!.height / 2 - (day!.y + day!.height / 2))).toBeLessThan(2) // centred on the day text
  await help.click()
  await expect(page).toHaveURL(/#about$/)
  const sheet = page.getByRole('dialog', { name: 'About this app' })
  await expect(sheet).toContainText('Not affiliated with Draaimolen')
  await expect(sheet.locator('a[href="https://github.com/ellienieuwdorp"]')).toHaveText('GitHub')
  await expect(sheet.locator('a[href="https://instagram.com/_ellie_beans"]')).toHaveText('Instagram')
  await expect(sheet.locator('a[href="mailto:ellie@nieuwdorp.me"]')).toHaveText('Email')
  await expect(sheet.locator('.plug a[href="https://wavfeed.com"]')).toHaveText('wavfeed')
  await expect(page.locator('.dock-right button')).toHaveCount(1)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page).not.toHaveURL(/#about/)
})
