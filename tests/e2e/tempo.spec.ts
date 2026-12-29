import { test, expect, type Page } from '@playwright/test'

const slider = (page: Page) => page.getByRole('slider', { name: 'Tempo', exact: true })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('tempo accepts typed BPM as a single undoable edit, and cancel leaves no change', async ({ page }) => {
  await page.goto('./')
  const value = slider(page)
  await value.press('Enter')
  const input = page.getByRole('textbox', { name: 'BPM' })
  await input.fill('59')
  await expect(button(page, 'Apply')).toBeDisabled()
  await input.fill('181')
  await expect(button(page, 'Apply')).toBeDisabled()
  await input.fill('')
  await input.pressSequentially('123')
  await input.press('Enter')
  await expect(value).toHaveAttribute('aria-valuenow', '123')
  await expect(value).toBeFocused()
  await value.click()
  await input.fill('96')
  await input.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(value).toHaveAttribute('aria-valuenow', '123')
  await page.keyboard.press('Control+z')
  await expect(value).toHaveAttribute('aria-valuenow', '112')
})

test('space on the tap pad uses event times and leaves playback alone', async ({ page }) => {
  await page.goto('./')
  await slider(page).click()
  const pad = button(page, 'Tap tempo')
  await pad.focus()
  // Отсчёт идёт по времени события. Точная сетка не зависит от нагрузки программного WebGL на CI.
  for (const ms of [100, 600, 1100, 1600]) {
    await pad.evaluate((el, time) => {
      const event = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true })
      Object.defineProperty(event, 'timeStamp', { value: time })
      el.dispatchEvent(event)
    }, ms)
  }
  await expect(page.getByText('Taps 4')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'BPM' })).toHaveValue('120')
  await button(page, 'Apply').click()
  await expect(slider(page)).toHaveAttribute('aria-valuenow', '120')
  await page.reload()
  await expect(slider(page)).toHaveAttribute('aria-valuenow', '120')
})

test('drag and keyboard still adjust directly without a dialog', async ({ page }) => {
  await page.goto('./')
  const value = slider(page)
  await value.scrollIntoViewIfNeeded()
  const rect = (await value.boundingBox())!
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - 20, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(value).toHaveAttribute('aria-valuenow', '122')
  await value.press('ArrowDown')
  await expect(value).toHaveAttribute('aria-valuenow', '121')
  await value.press('Home')
  await expect(value).toHaveAttribute('aria-valuenow', '60')
  await value.press('End')
  await expect(value).toHaveAttribute('aria-valuenow', '180')
})

test.describe('touch tempo', () => {
  test.use({
    viewport: { width: 320, height: 680 },
    locale: 'ru-RU',
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('a tap on the digits opens the Russian editor and each touch counts once', async ({ page }) => {
    await page.goto('./')
    const value = page.getByRole('slider', { name: 'Темп', exact: true })
    await value.tap()
    await button(page, 'Настучать темп').tap()
    await expect(page.getByText('Удары 1')).toBeVisible()
    const dialog = page.getByRole('dialog')
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await button(page, 'Отмена').tap()
    await expect(dialog).toHaveCount(0)
    await expect(value).toHaveAttribute('aria-valuenow', '112')
  })
})
