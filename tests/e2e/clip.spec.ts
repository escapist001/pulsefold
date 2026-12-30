import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import { encodeSong, presets } from '../../src/model.ts'

test.use({ launchOptions: { args: ['--disable-webgl'] } })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('direct link preserves the draft, hash and other parameters without autoplay', async ({ page }) => {
  const demo = encodeSong(presets[0])
  const draft = encodeSong(presets[1])
  await page.addInitScript((saved) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('pulsefold.draft.v1', saved)
      sessionStorage.setItem('seeded', '1')
    }
  }, draft)
  await page.goto('./?view=clip&from=gallery#' + demo)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Solar Drift')
  await expect(button(page, 'Play preview')).toBeEnabled()
  await expect(page.getByLabel('Playhead')).toHaveValue('0')
  await page.keyboard.press('Escape')
  expect(new URL(page.url()).search).toBe('?from=gallery')
  expect(new URL(page.url()).hash).toBe('#' + demo)
  expect(await page.evaluate(() => localStorage.getItem('pulsefold.draft.v1'))).toBe(draft)
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('pulsefold.draft.v1'))).toBe(draft)
})

test('render a loop, decode the video and the stereo music in the actual file', async ({ page }) => {
  test.setTimeout(90000)
  await page.goto('./')
  if (process.env.APP_URL || process.env.CI) {
    // Даже при первом открытии редактора без сети нужны оба ленивых модуля.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await page.context().setOffline(true)
    await page.reload()
  }
  await button(page, 'Video').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '1', exact: true }).click()
  const download = page.waitForEvent('download', { timeout: 72000 })
  await button(page, 'Download video').click()
  const file = await download
  const bytes = await readFile(await file.path())
  expect(file.suggestedFilename()).toMatch(/Solar-Drift-orbit-1x1\.(mp4|webm)$/)
  const result = await page.evaluate(
    async ({ data, type }) => {
      const src = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const video = document.createElement('video')
      const audio = new AudioContext()
      try {
        await new Promise<void>((resolve, reject) => {
          video.onloadeddata = () => resolve()
          video.onerror = () => reject(new Error('Video decoder rejected the downloaded file'))
          video.src = URL.createObjectURL(new Blob([src], { type }))
        })
        const pcm = await audio.decodeAudioData(src.buffer)
        return {
          w: video.videoWidth,
          h: video.videoHeight,
          length: pcm.duration,
          channels: pcm.numberOfChannels,
          sound: pcm.getChannelData(0).some((v) => Math.abs(v) > 0.05),
        }
      } finally {
        URL.revokeObjectURL(video.src)
        await audio.close()
      }
    },
    {
      data: bytes.toString('base64'),
      type: file.suggestedFilename().endsWith('.mp4') ? 'video/mp4' : 'video/webm',
    },
  )
  expect(result).toMatchObject({ w: 1080, h: 1080, channels: 2, sound: true })
  expect(Math.abs(result.length - 240 / 112)).toBeLessThan(0.18)
})

test('seek in the arranged song, render a still and cancel video', async ({ page }) => {
  await page.goto('./')
  await button(page, 'Song').click()
  await button(page, 'Video').click()
  await button(page, 'Jump to bar 4').click()
  await expect(button(page, 'Jump to bar 4')).toHaveAttribute('aria-current', 'step')
  await button(page, 'Echo').click()
  await button(page, '16:9').click()
  const download = page.waitForEvent('download')
  await button(page, 'Save frame as PNG').click()
  const image = await readFile(await (await download).path())
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1920, 1080])
  await button(page, 'Download video').click()
  await button(page, 'Cancel rendering').click()
  await expect(button(page, 'Download video')).toBeEnabled()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Video')).toBeFocused()
})

test('phone player supports touch, pause, format changes and keyboard seeking', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    locale: 'ru-RU',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  try {
    await page.goto('./?view=clip')
    await button(page, 'Цветение').tap()
    await button(page, '9:16').tap()
    await button(page, 'Слушать клип').tap()
    await expect(page.getByLabel('Позиция в клипе')).not.toHaveValue('0')
    await button(page, 'Пауза').tap()
    const playhead = page.getByLabel('Позиция в клипе')
    await playhead.press('Home')
    await playhead.press('ArrowRight')
    await expect(playhead).toHaveAttribute('aria-valuetext', '0:00.5')
    const box = await page.getByRole('dialog').evaluate((el) => ({
      width: el.scrollWidth - el.clientWidth,
      height: el.scrollHeight - el.clientHeight,
    }))
    expect(box).toEqual({ width: 0, height: 0 })
  } finally {
    await page.close()
  }
})
