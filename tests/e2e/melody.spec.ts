import { expect, test } from '@playwright/test'

test('keyboard melody edits survive reload and undo as a single take', async ({ page }) => {
  await page.goto('./')
  const trigger = page.getByRole('button', { name: 'Melody', exact: true })
  const dialog = page.getByRole('dialog')
  const first = dialog.getByRole('button', { name: 'Step 1 · D4', exact: true })
  await trigger.click()
  await first.press('Enter')
  await first.press('ArrowUp')
  const next = dialog.getByRole('button', { name: 'Step 1 · F4', exact: true })
  await expect(next).toBeFocused()
  await next.press('Enter')
  await expect(next).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('button', { name: 'Listen' }).click()
  await expect(dialog.locator('.mel-now')).toHaveCount(6)
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(trigger).toBeFocused()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await trigger.click()
  await expect(next).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await page.reload()
  await trigger.click()
  await expect(next).toHaveAttribute('aria-pressed', 'true')
})

test.describe('phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    locale: 'ru-RU',
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  test('edit then dismiss a playing take without changing the mix', async ({ page }) => {
    await page.goto('./')
    const open = page.getByRole('button', { name: 'Мелодия', exact: true })
    const dialog = page.getByRole('dialog')
    await open.tap()
    const first = dialog.getByRole('button', { name: 'Шаг 1 · D4', exact: true })
    await first.tap()
    await expect(first).toHaveAttribute('aria-pressed', 'true')
    await dialog.getByRole('button', { name: 'Слушать' }).tap()
    await expect(dialog.getByRole('button', { name: 'Стоп' })).toBeVisible()
    expect(
      await dialog.evaluate((el) => el.clientHeight >= el.scrollHeight && el.clientWidth >= el.scrollWidth),
    ).toBe(true)
    await dialog.getByRole('button', { name: 'Отмена' }).tap()
    await open.tap()
    await expect(first).toHaveAttribute('aria-pressed', 'false')
  })
})
