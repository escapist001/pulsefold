import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const lengthOf = (page: Page) => page.getByRole('combobox', { name: 'Song length' })

test('a 16-bar score keeps local mutes, blend and order through undo and a shared URL', async ({
  page,
  browser,
}) => {
  await page.goto('./')
  await button(page, 'Song').click()
  await expect(lengthOf(page)).toHaveValue('8')
  await lengthOf(page).selectOption('16')
  await page.getByRole('combobox', { name: 'Fill arrangement' }).selectOption('flat')
  await button(page, 'Bar 16').click()
  await expect(button(page, 'Bar 16')).toHaveAttribute('aria-pressed', 'true')
  const kick = button(page, 'Kick in bar 16')
  await kick.click()
  await expect(kick).toHaveAttribute('aria-pressed', 'false')
  await expect(button(page, 'Mute Kick')).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Undo').click()
  await expect(kick).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Redo').click()
  await expect(kick).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('slider', { name: 'Bar blend' }).press('End')
  await button(page, 'Loop').click()
  await expect(lengthOf(page)).toHaveCount(0)
  await button(page, 'Song').click()
  await button(page, 'Share').click()
  const url = await page.getByRole('dialog').getByRole('textbox').inputValue()
  expect(Buffer.from(new URL(url).hash.slice(1), 'base64url')[0]).toBe(2)

  // У получателя не должно быть доступа к черновикам отправителя.
  const recipient = await browser.newPage({ locale: 'en-US' })
  try {
    await recipient.goto(url)
    await expect(button(recipient, 'Song')).toHaveAttribute('aria-pressed', 'true')
    await expect(lengthOf(recipient)).toHaveValue('16')
    await button(recipient, 'Bar 16').click()
    await expect(button(recipient, 'Kick in bar 16')).toHaveAttribute('aria-pressed', 'false')
    await expect(recipient.getByRole('slider', { name: 'Bar blend' })).toHaveValue('100')
    await button(recipient, 'Bar 15').click()
    await expect(button(recipient, 'Kick in bar 15')).toHaveAttribute('aria-pressed', 'true')
    await expect(recipient.getByRole('slider', { name: 'Bar blend' })).toHaveValue('0')
  } finally {
    await recipient.close()
  }
})

test('MIDI import recovers from invalid data and waits for approval before loading both patterns', async ({
  page,
}) => {
  await page.goto('./')
  await button(page, 'Import MIDI').click()
  const picker = page.getByRole('dialog').locator('input[type=file]')
  await picker.setInputFiles({ name: 'broken.mid', mimeType: 'audio/midi', buffer: Buffer.from('broken') })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(button(page, 'Load patterns')).toHaveCount(0)

  // Независимый SMF 0 при 24 тиках на четверть. Бочка на второй
  // шестнадцатой такта A и малый барабан на первой доле такта B.
  const midi = Buffer.from('4d546864000000060000000100184d54726b0000000c0699246e5a99264800ff2f00', 'hex')
  await picker.setInputFiles({ name: 'Guest.mid', mimeType: 'audio/midi', buffer: midi })
  await expect(page.getByRole('dialog').getByText('Guest', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Solar Drift', { exact: true })).toBeVisible()
  await button(page, 'Load patterns').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Guest', { exact: true })).toBeVisible()
  await button(page, 'Grid view').click()
  await expect(button(page, 'Kick 2 accent')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Pattern B').click()
  await expect(button(page, 'Snare 1')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Kick 2')).toHaveAttribute('aria-pressed', 'false')
})

test('exporting a two-bar song downloads five aligned WAV stems including a silent kick', async ({
  page,
}) => {
  await page.goto('./')
  await button(page, 'Song').click()
  await lengthOf(page).selectOption('2')
  await page.getByRole('combobox', { name: 'Fill arrangement' }).selectOption('flat')
  await button(page, 'Mute Kick').click()
  await button(page, 'Export').click()
  await page.getByRole('button', { name: /^ZIP/ }).click()
  const pending = page.waitForEvent('download')
  await button(page, 'Download ZIP').click()
  const download = await pending
  expect(download.suggestedFilename()).toBe('Solar-Drift-112bpm-2x.zip')
  const files = unzipSync(await readFile(await download.path()))
  expect(Object.keys(files)).toHaveLength(5)
  for (const voice of ['Kick', 'Snare', 'Hi-hat', 'Bass', 'Pluck']) {
    const name = Object.keys(files).find((key) => key.endsWith('-' + voice + '.wav'))
    expect(name).toBeDefined()
    const bytes = Buffer.from(files[name!])
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF')
    expect(bytes.toString('ascii', 8, 12)).toBe('WAVE')
    expect(bytes.readUInt16LE(22)).toBe(2)
    expect(bytes.readUInt32LE(24)).toBe(44_100)
    expect(bytes.readUInt16LE(34)).toBe(16)
    expect(bytes.length).toBe(44 + Math.round((44_100 * 480) / 112) * 4)
    expect(bytes.subarray(44).some(Boolean)).toBe(voice !== 'Kick')
  }
})
