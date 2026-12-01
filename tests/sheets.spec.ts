import type { Page } from '@playwright/test'
import { expect, FRI, open, set, sheet, test } from './helpers'

const close = (page: Page) => page.getByRole('button', { name: 'Close' }).click()
async function expectClosed(page: Page) {
  await expect(sheet(page)).toHaveCount(0)
  await expect(page).not.toHaveURL(/#/)
}

test('a set opens its artist sheet; ✕, backdrop and back each close it', async ({ page }) => {
  await open(page, FRI)
  const block = set(page, 'fri-strobe-1915')

  await block.click()
  await expect(page).toHaveURL(/#set\/fri-strobe-1915$/)
  await expect(sheet(page).locator('.title')).toHaveText("Angel D'lite b2b Kim Ann Foxman")
  await expect(sheet(page).locator('.meta')).toContainText('on now')
  await close(page)
  await expectClosed(page)

  await block.click()
  await expect(sheet(page)).toBeVisible()
  await page.mouse.click(page.viewportSize()!.width / 2, 8)
  await expectClosed(page)

  await block.click()
  await expect(sheet(page)).toBeVisible()
  await page.goBack()
  await expectClosed(page)
})

test('a #set/ link opens that sheet on load, and closing it leaves the grid', async ({ page }) => {
  await open(page, FRI + '#set/fri-strobe-1915')
  await expect(sheet(page).locator('.title')).toHaveText("Angel D'lite b2b Kim Ann Foxman")
  await close(page)
  await expectClosed(page)
})

test('stars persist across reloads, also when localStorage is cleared', async ({ page }) => {
  await open(page, FRI)
  const block = set(page, 'fri-strobe-1915')
  const star = page.getByRole('button', { name: 'Star this set' })
  const badge = page.getByRole('button', { name: 'Show starred sets only' }).locator('.badge')

  await block.click()
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await close(page)
  await expect(block).toHaveClass(/starred/)
  await expect(badge).toHaveText('1')

  await page.reload()
  await expect(block).toHaveClass(/starred/)
  // Safari can evict localStorage of an installed app; the IndexedDB copy brings the stars back.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(block).toHaveClass(/starred/)
  await expect(badge).toHaveText('1')

  await block.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await star.click()
  await close(page)
  await expect(block).not.toHaveClass(/starred/)
  await expect(badge).toHaveCount(0)
})

test('search matches accents and b2b fragments, and a result opens its set', async ({ page }) => {
  await open(page, FRI)
  await page.getByRole('button', { name: 'Search' }).click()
  const input = page.getByPlaceholder('Artist or stage')
  await expect(input).toBeFocused()
  const rows = sheet(page).locator('.row')
  await expect(rows).toHaveCount(0)

  await input.fill('carre')
  await expect(rows.filter({ hasText: 'Annebel b2b Carré' }).locator('mark')).toHaveText('Carré')
  await input.fill('zzzz')
  await expect(sheet(page)).toContainText('Nothing matches.')

  await input.fill('obj')
  const row = rows.filter({ hasText: 'Eris Drew b2b Objekt' })
  await expect(row).toHaveCount(1)
  await expect(row.locator('mark')).toHaveText('Obj')
  await expect(row.locator('.row-sub')).toContainText('Fri 21:00 – 23:00 · Forest Rave · in 1 h 20')

  await row.click()
  await expect(page).toHaveURL(/#set\/fri-forest-rave-2100$/)
  await expect(sheet(page).locator('.title')).toHaveText('Eris Drew b2b Objekt')
  // the artist sheet replaced the search sheet in history: one back is the grid
  await page.goBack()
  await expectClosed(page)
  await expect(page.getByRole('button', { name: 'Search' })).toBeVisible()
})

test('the help button opens the about sheet with its links', async ({ page }) => {
  await open(page, FRI)
  await page.getByRole('button', { name: 'About this app' }).click()
  await expect(page).toHaveURL(/#about$/)
  const about = page.getByRole('dialog', { name: 'About this app' })
  await expect(about).toContainText('Not affiliated with Draaimolen')
  const links: [string, string][] = [
    ['Source code on GitHub', 'https://github.com/ellienieuwdorp/draaimolen-timetable'],
    ['GitHub', 'https://github.com/ellienieuwdorp'],
    ['Instagram', 'https://instagram.com/_ellie_beans'],
    ['Email', 'mailto:ellie@nieuwdorp.me'],
    ['wavfeed', 'https://wavfeed.com'],
  ]
  for (const [name, href] of links) await expect(about.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
  await close(page)
  await expectClosed(page)
})
