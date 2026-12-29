import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const key = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('3D wheel accepts a stroke as a single edit and can be reassembled', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('./')
  await expect(key(page, 'Tilt 3D model')).toBeVisible()
  const wheel = page.locator('.wheel canvas')
  await expect(wheel).toHaveCSS('opacity', '1')
  const box = (await wheel.boundingBox())!
  const pad = (step: number) =>
    [
      box.x + box.width * (0.5 + (235 / 600) * Math.sin((step * Math.PI) / 8)),
      box.y + box.height * (0.5 - (235 / 600) * Math.cos((step * Math.PI) / 8)),
    ] as const
  await page.mouse.move(...pad(1))
  await page.mouse.down()
  for (const step of [2, 3]) await page.mouse.move(...pad(step), { steps: 6 })
  await page.mouse.up()
  await key(page, 'Grid view').click()
  // На программном WebGL первый шаг может длиться дольше порога акцента.
  // При любой скорости весь штрих должен получить одну силу и отменяться за раз.
  const kick = (n: number) => page.getByRole('button', { name: new RegExp('^Kick ' + n + '( accent)?$') })
  await expect(kick(2)).toHaveAttribute('data-level', /^[12]$/)
  const level = (await kick(2).getAttribute('data-level'))!
  for (const n of [2, 3, 4]) {
    await expect(kick(n)).toHaveAttribute('aria-pressed', 'true')
    await expect(kick(n)).toHaveAttribute('data-level', level)
  }
  await key(page, 'Undo').click()
  for (const n of [2, 3, 4]) await expect(key(page, 'Kick ' + n)).toHaveAttribute('aria-pressed', 'false')
  await key(page, 'Circular view').click()
  await key(page, 'Tilt 3D model').click()
  await key(page, 'Separate rings').click()
  await expect(key(page, 'Separate rings')).toHaveAttribute('aria-pressed', 'true')
  await key(page, 'Tilt 3D model').click()
  await expect(key(page, 'Separate rings')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('h1').click()
  await page.keyboard.press('Space')
  await expect(key(page, 'Stop')).toBeVisible()
  await expect
    .poll(() => page.locator('.waveform').evaluate((el) => el.getAttribute('style')))
    .not.toContain('100%')
  await page.keyboard.press('Space')
  await expect(key(page, 'Play')).toBeVisible()
  expect(errors).toEqual([])
})

test('recorded notes land on the active pattern and stop disarms recording', async ({ page }) => {
  await page.goto('./')
  await key(page, 'Pattern B').click()
  await key(page, 'Grid view').click()
  const accents = page.locator('.step-grid button[data-level="2"]')
  const before = await accents.count()
  await key(page, 'Record hits').click()
  await expect(key(page, 'Stop')).toBeVisible()
  await expect(key(page, 'Record hits')).toHaveAttribute('aria-pressed', 'true')
  const active = page.locator('.step-grid button[data-current=true]')
  await expect(active).toHaveCount(5)
  // Акцентируем несколько разных голосов. Хотя бы один из них был пуст на этой доле.
  for (const code of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'])
    await page.keyboard.press('Shift+' + code)
  await expect(key(page, 'Undo')).toBeEnabled()
  await key(page, 'Stop').click()
  await expect(key(page, 'Record hits')).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(page.getByRole('slider', { name: 'Morph' })).toHaveValue('100')
  await key(page, 'Grid view').click()
  await expect.poll(() => accents.count()).toBeGreaterThan(before)
})

test('a shared poster is a downloadable 1600 × 2000 PNG', async ({ page }) => {
  await page.goto('./')
  await key(page, 'Share').click()
  const file = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Poster PNG' }).click()
  const bytes = await readFile(await (await file).path())
  expect(bytes.toString('ascii', 1, 4)).toBe('PNG')
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1600, 2000])
})

test('dragging over the grid is one undo operation', async ({ page }) => {
  await page.goto('./')
  await key(page, 'Grid view').click()
  const cell = (n: number) => key(page, 'Kick ' + n)
  // Рассчитываем маршрут до нажатия. Пока Playwright проверяет стабильность
  // каждого hover, на загруженном компьютере успевает сработать акцент (450 мс).
  const points = await Promise.all(
    [2, 3, 4].map(async (n) => {
      const box = (await cell(n).boundingBox())!
      return [box.x + box.width / 2, box.y + box.height / 2] as const
    }),
  )
  await page.mouse.move(...points[0]!)
  await page.mouse.down()
  await page.mouse.move(...points[1]!)
  await page.mouse.move(...points[2]!)
  await page.mouse.up()
  for (const i of [2, 3, 4]) await expect(cell(i)).toHaveAttribute('aria-pressed', 'true')
  await key(page, 'Undo').click()
  for (const i of [2, 3, 4]) await expect(cell(i)).toHaveAttribute('aria-pressed', 'false')
})

test('holding a grid cell deliberately adds an accent and can be undone', async ({ page }) => {
  await page.goto('./')
  await key(page, 'Grid view').click()
  await key(page, 'Kick 2').hover()
  await page.mouse.down()
  await expect(key(page, 'Kick 2 accent')).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await key(page, 'Undo').click()
  await expect(key(page, 'Kick 2')).toHaveAttribute('aria-pressed', 'false')
})

test('built site can reopen and render a poster offline', async ({ page, context }) => {
  test.skip(!process.env.APP_URL && !process.env.CI, 'The dev server intentionally has no service worker')
  await page.goto('./')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await key(page, 'Tempo +1').click()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('slider', { name: 'Tempo' })).toHaveAttribute('aria-valuenow', '113')
  await key(page, 'Share').click()
  await expect(page.getByRole('link', { name: 'Poster PNG' })).toBeVisible()
})

test.describe('Touch and reduced motion', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' })
  test('tap a hit, drag a knob, play and save a pattern', async ({ page }) => {
    await page.goto('./')
    const box = (await page.locator('.wheel').boundingBox())!
    await page.touchscreen.tap(box.x + box.width * 0.65, box.y + box.height * 0.14)
    await key(page, 'Grid view').tap()
    await expect(key(page, 'Kick 2')).toHaveAttribute('aria-pressed', 'true')
    await key(page, 'Circular view').tap()
    await key(page, 'Play').tap()
    await expect(key(page, 'Stop')).toBeVisible()
    await key(page, 'Stop').tap()
    const swing = page.getByRole('slider', { name: 'Swing' })
    await key(page, 'Undo').scrollIntoViewIfNeeded()
    const control = (await swing.boundingBox())!
    const session = await page.context().newCDPSession(page)
    const x = control.x + 20,
      y = control.y + 20
    // Кадры реального жеста важны. Мгновенный скачок на 60 пикселей Chromium
    // принимает за бросок и гасит следующий tap для остановки инерции.
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let dy = 6; dy <= 60; dy += 6) {
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - dy }] })
    }
    await expect(swing).toHaveAttribute('aria-valuenow', '39')
    // Удерживаем ручку в новой точке, пока не закончится измерение скорости касания.
    await page.waitForTimeout(200)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await key(page, 'Undo').tap()
    await expect(swing).toHaveAttribute('aria-valuenow', '14')
    await page.reload()
    await key(page, 'Grid view').tap()
    await expect(key(page, 'Kick 2')).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  })
})
