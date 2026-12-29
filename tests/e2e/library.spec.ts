import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import { encodeSong, presets } from '../../src/model.ts'

test.use({ launchOptions: { args: ['--disable-webgl'] } })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const draft = (page: Page) => page.evaluate(() => localStorage.getItem('pulsefold.draft.v1'))
async function download(page: Page, action: string) {
  const pending = page.waitForEvent('download')
  await button(page, action).click()
  const file = await pending
  expect(file.suggestedFilename()).toMatch(/\.pulsefold\.json$/)
  return readFile(await file.path())
}
async function load(page: Page, buffer: Buffer) {
  await page
    .getByRole('dialog')
    .locator('input[type=file]')
    .setInputFiles({ name: 'Music.pulsefold.json', mimeType: 'application/json', buffer })
}

test('renaming, cancelling and undoable project recall survive a page reload', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Song').click()
  await page.getByRole('combobox', { name: 'Song length' }).selectOption('16')
  await button(page, 'My tracks').click()
  await page.getByRole('textbox', { name: 'Loop name' }).fill('Night')
  await button(page, 'Save copy').click()
  await button(page, 'My tracks').click()
  await button(page, 'Rename Night').click()
  const text = page.getByRole('textbox', { name: 'New name' })
  await expect(text).toBeFocused()
  await text.fill('No')
  await text.press('Escape')
  await expect(button(page, 'Rename Night')).toBeFocused()
  await button(page, 'Rename Night').click()
  await text.fill('Север')
  await text.press('Enter')
  await expect(button(page, 'Rename Север')).toBeFocused()
  await button(page, 'Delete Север').click()
  await button(page, 'Cancel').click()
  await button(page, /^Lunar Steps/).click()
  await page.reload()
  await button(page, 'My tracks').click()
  await button(page, 'Север').click()
  await expect(page.getByRole('combobox', { name: 'Song length' })).toHaveValue('16')
  await button(page, 'Undo').click()
  await expect(button(page, 'Presets · Lunar Steps')).toBeVisible()
})

test('project and library files merge, valid editions survive broken files and duplicate imports', async ({
  page,
  browser,
}) => {
  await page.goto('./')
  await button(page, 'My tracks').click()
  await page.getByRole('textbox', { name: 'Loop name' }).fill('Jazz')
  await button(page, 'Save copy').click()
  await button(page, 'My tracks').click()
  const project = await download(page, 'Download project')
  await button(page, /^Copper Bloom/).click()
  await button(page, 'Song').click()
  await button(page, 'My tracks').click()
  const backup = await download(page, 'Back up all')
  const other = await browser.newPage({ locale: 'en-US' })
  try {
    await other.goto('./')
    await button(other, 'Tempo +1').click()
    await button(other, 'My tracks').click()
    const original = await draft(other)
    await load(other, project)
    await expect(button(other, 'Jazz')).toBeVisible()
    await load(other, Buffer.from('x'))
    await expect(other.getByRole('alert')).toBeVisible()
    await expect(button(other, 'Jazz')).toBeVisible()
    await load(other, backup)
    await expect(button(other, 'Copper Bloom')).toBeVisible()
    await expect(button(other, 'Jazz')).toHaveCount(1)
    await load(other, backup)
    await expect(other.getByText('These tracks are already in your library.')).toBeVisible()
    expect(await draft(other)).toEqual(original)
    await button(other, 'Copper Bloom').click()
    await expect(other.getByRole('combobox', { name: 'Song length' })).toHaveValue('8')
  } finally {
    await other.close()
  }
})

test('saving from a link leaves the draft intact and the draft can be recovered after edits', async ({
  page,
}) => {
  await page.goto('./')
  await button(page, 'Tempo +1').click()
  const original = await draft(page)
  const link = './#' + encodeSong(presets[3])
  await page.goto(link)
  await expect(button(page, 'Presets · Lunar Steps')).toBeVisible()
  await button(page, 'My tracks').click()
  await page.getByRole('textbox', { name: 'Loop name' }).fill('Copy from link')
  await button(page, 'Save copy').click()
  expect(await draft(page)).toEqual(original)
  await button(page, 'Tempo +1').click()
  await expect(page).not.toHaveURL(/#/)
  await page.reload()
  await button(page, 'My tracks').click()
  await expect(button(page, 'Copy from link')).toBeVisible()
  await button(page, 'Previous draft · Solar Drift').click()
  expect(await draft(page)).toEqual(original)
})

test('filtering a legacy collection preserves row identity and detects edits from another tab', async ({
  page,
}) => {
  const tracks = Array.from({ length: 12 }, (_, i) =>
    encodeSong({ ...presets[0], name: 'Session ' + (i + 1) }),
  )
  await page.goto('./')
  await page.evaluate((items) => localStorage.setItem('pulsefold.shelf.v1', JSON.stringify(items)), tracks)
  await button(page, 'My tracks').click()
  await expect(button(page, 'Session 12')).toHaveCount(0)
  await button(page, /^Show more/).click()
  await expect(button(page, 'Session 12')).toBeVisible()
  await page.getByRole('searchbox').fill('session 12')
  await button(page, 'Rename Session 12').click()
  await page.getByRole('textbox', { name: 'New name' }).fill('Never saved')
  await page.evaluate(() => localStorage.removeItem('pulsefold.shelf.v1'))
  await button(page, 'Apply name').click()
  await expect(page.getByRole('alert')).toContainText('another tab')
  expect(await page.evaluate(() => localStorage.getItem('pulsefold.shelf.v1'))).toBeNull()
})

test('files remain downloadable when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new Error('denied')
      },
    }),
  )
  await page.goto('./')
  await button(page, 'My tracks').click()
  await button(page, 'Save copy').click()
  await expect(page.getByRole('alert')).toContainText('Storage unavailable')
  const file = await download(page, 'Download project')
  expect(JSON.parse(file.toString()).songs).toEqual([encodeSong(presets[0])])
  await load(page, file)
  await button(page, 'Solar Drift').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Russian touch layout keeps long titles and inline delete within a 320px dialog', async ({
  browser,
}) => {
  const page = await browser.newPage({
    locale: 'ru-RU',
    hasTouch: true,
    viewport: { width: 320, height: 680 },
    reducedMotion: 'reduce',
  })
  try {
    await page.goto('./')
    const name = 'Щ'.repeat(48)
    await button(page, 'Мои треки').tap()
    await page.getByRole('textbox', { name: 'Название' }).fill(name)
    await button(page, 'Сохранить').tap()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await button(page, 'Мои треки').tap()
    await button(page, 'Удалить ' + name).tap()
    expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await button(page, 'Отмена').tap()
    await expect(button(page, name)).toBeVisible()
  } finally {
    await page.close()
  }
})
