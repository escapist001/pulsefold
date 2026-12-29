import { expect, test, type Locator, type Page } from '@playwright/test'
import { decodeSong } from '../../src/model.ts'
import { voices } from '../../src/types.ts'

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true })
const slider = (dialog: Locator, name: string) => dialog.getByRole('slider', { name, exact: true })

// Ссылка отражает сохранённые ноты и микс. Во время прослушивания движок
// временно заглушает остальные инструменты, и эти настройки должны исчезнуть.
async function sharedSong(page: Page) {
  await button(page, 'Share').click()
  const link = await page.getByRole('textbox', { name: 'Editable link' }).inputValue()
  const song = decodeSong(new URL(link).hash.slice(1))
  if (!song) throw new Error('Share produced an unreadable score')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return song
}

test('listen, stop and cancel leave the loop and undo history intact', async ({ page }) => {
  await page.goto('./')
  const before = await sharedSong(page)
  await button(page, 'Rhythm').click()
  const dialog = page.getByRole('dialog')
  await button(dialog, 'Bass').click()
  await slider(dialog, 'Hits').press('End')
  await expect(slider(dialog, 'Hits')).toHaveValue('16')
  await button(dialog, 'Listen').click()
  await button(dialog, 'Stop').click()
  await expect(button(dialog, 'Listen')).toBeVisible()
  await button(dialog, 'Cancel').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeDisabled()
  expect(await sharedSong(page)).toEqual(before)
})

test('keyboard edits only Snare in B and one undo restores the entire score', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Pattern B').click()
  const before = await sharedSong(page)
  expect(before.morph).toBe(100)

  await button(page, 'Rhythm').press('Enter')
  const dialog = page.getByRole('dialog')
  await button(dialog, 'Snare').press('Space')
  const hits = slider(dialog, 'Hits')
  const shift = slider(dialog, 'Shift')
  const accents = slider(dialog, 'Accents')
  await hits.press('Home')
  for (let i = 0; i < 3; i++) await hits.press('ArrowRight')
  await shift.press('End')
  await accents.press('Home')
  await accents.press('ArrowRight')
  await accents.press('ArrowRight')
  await expect(hits).toHaveValue('4')
  await expect(shift).toHaveValue('15')
  await expect(accents).toHaveValue('2')
  await button(dialog, 'Apply').press('Enter')
  await expect(dialog).toHaveCount(0)

  // При сдвиге на 15 первый акцент переходит на последний шаг такта.
  const expected = structuredClone(before)
  expected.tracks[voices.indexOf('Snare')].b = [0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2]
  expect(expected).not.toEqual(before)
  expect(await sharedSong(page)).toEqual(expected)
  await button(page, 'Undo').click()
  expect(await sharedSong(page)).toEqual(before)
})

test('Escape dismisses a playing preview without committing its settings', async ({ page }) => {
  await page.goto('./')
  const before = await sharedSong(page)
  const trigger = button(page, 'Rhythm')
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog')
  await slider(dialog, 'Shift').press('End')
  await button(dialog, 'Listen').press('Space')
  await expect(button(dialog, 'Stop')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await sharedSong(page)).toEqual(before)
})

test.describe('Russian rhythm editor on a phone', () => {
  test.use({
    viewport: { width: 360, height: 740 },
    locale: 'ru-RU',
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })

  test('voice buttons and controls fit at 360px', async ({ page }) => {
    await page.goto('./')
    await button(page, 'Ритм').tap()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('slider')).toHaveCount(3)
    for (const voice of voices) await button(dialog, voice).tap()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await button(dialog, 'Отмена').tap()
    await expect(dialog).toHaveCount(0)
  })
})
