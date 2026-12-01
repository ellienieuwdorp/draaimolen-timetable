import { expect, test as base, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'

/** The display font is not in the repo (bring your own copy); without it, its request may fail, e.g. offline. */
const FONT = '/fonts/druk-wide-medium.otf'
const fontMissing = !existsSync(new URL(`../public${FONT}`, import.meta.url))

/** `test` that fails on any console error or uncaught exception in the page. */
export const test = base.extend<{ consoleErrors: void }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() !== 'error' || (fontMissing && m.location().url.endsWith(FONT))) return
        errors.push(`${m.text()} (${m.location().url})`)
      })
      page.on('pageerror', (e) => errors.push(e.message))
      await use()
      expect(errors, 'console errors').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** App URL with the clock pinned to an Amsterdam wall time. */
export const at = (time: string) => `/?now=${time}`
export const FRI = at('2026-09-04T19:40')

export const set = (page: Page, id: string) => page.locator(`.set[data-id="${id}"]`)
export const dayLabel = (page: Page) => page.locator('.band-row1 .on')
export const sheet = (page: Page) => page.getByRole('dialog')

export async function open(page: Page, url: string) {
  await page.goto(url)
  await expect(page.locator('.set').first()).toBeVisible()
}

export const scrollTo = (page: Page, top: number) => page.locator('.scroller').evaluate((el, y) => el.scrollTo(0, y), top)

/** Bottom edge of the top band (stage row and its fade), in viewport px. */
export const bandBottom = (page: Page) => page.locator('.band').evaluate((el) => el.getBoundingClientRect().bottom)
export const top = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top)
