import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

// Прогоняем сценарии и там, где драйвер не может создать контекст WebGL.
// Отдельный набор проверяет объёмную модель с включённым ускорением.
test.use({ launchOptions: { args: ['--disable-webgl'] } })

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await expect(button(page, 'Presets · Solar Drift')).toBeVisible()
})

test('Mixer edits undo and redo individually and survive a reload', async ({ page }) => {
  const kick = slider(page, 'Kick volume')
  const mute = button(page, 'Mute Snare')
  const solo = button(page, 'Solo Bass')
  await expect(button(page, 'Undo')).toBeDisabled()
  await kick.press('ArrowLeft')
  await expect(kick).toHaveValue('89')
  await mute.click()
  await solo.click()
  await button(page, 'Undo').click()
  await expect(solo).toHaveAttribute('aria-pressed', 'false')
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+z')
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Control+Shift+z')
  await button(page, 'Redo').click()
  await expect(button(page, 'Redo')).toBeDisabled()
  await page.reload()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await expect(solo).toHaveAttribute('aria-pressed', 'true')
  await expect(kick).toHaveValue('89')
})

test('Grid keyboard edits, accents and copying between patterns', async ({ page }) => {
  await button(page, 'Grid view').click()
  await button(page, 'Kick 1 accent').press('ArrowRight')
  const note = button(page, 'Kick 2')
  await expect(note).toBeFocused()
  await expect(note).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Enter')
  await expect(note).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Shift+Enter')
  await expect(button(page, 'Kick 2 accent')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(button(page, 'Snare 2')).toBeFocused()
  await page.keyboard.press('End')
  await expect(button(page, 'Snare 16')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(button(page, 'Snare 1')).toBeFocused()
  await button(page, 'Pattern B').click()
  await expect(note).toHaveAttribute('aria-pressed', 'false')
  await button(page, 'Pattern A').click()
  await button(page, 'Copy A → B').click()
  await button(page, 'Pattern B').click()
  await expect(button(page, 'Kick 2 accent')).toHaveAttribute('aria-pressed', 'true')
  await expect(slider(page, 'Morph')).toHaveValue('100')
})

test('Variation respects locked lanes and can be reverted in one step', async ({ page }) => {
  await button(page, 'Grid view').click()
  const levels = (voice: string) =>
    button(page, new RegExp('^' + voice + ' [0-9]')).evaluateAll((pads) =>
      pads.map((pad) => pad.getAttribute('data-level')),
    )
  const original = await levels('Snare')
  const protectedNotes = await levels('Kick')
  expect(original).toHaveLength(16)
  expect(protectedNotes).toHaveLength(16)
  await button(page, 'Lock Kick').click()
  await button(page, 'Variation').click()
  expect(await levels('Kick')).toEqual(protectedNotes)
  expect(await levels('Snare')).not.toEqual(original)
  await button(page, 'Undo').click()
  expect(await levels('Snare')).toEqual(original)
  for (const voice of ['Snare', 'Hi-hat', 'Bass', 'Pluck']) {
    await button(page, 'Lock ' + voice).click()
  }
  await expect(button(page, 'Variation')).toBeDisabled()
})

test('Save a named preset, recall it after reload and confirm removal', async ({ page }) => {
  const library = button(page, /^Presets ·/)
  const name = 'Мой грув 02'
  await library.click()
  await button(page, /^Glass Harbor/).click()
  await expect(slider(page, 'Tempo')).toHaveAttribute('aria-valuenow', '86')
  await button(page, 'Tempo +1').click()
  await library.click()
  await page.getByRole('textbox', { name: 'Loop name' }).fill(name)
  await button(page, 'Save copy').click()
  await expect(library).toHaveAccessibleName('Presets · ' + name)
  await library.click()
  await button(page, /^Solar Drift/).click()
  await page.reload()
  await library.click()
  await button(page, name).click()
  await expect(slider(page, 'Tempo')).toHaveAttribute('aria-valuenow', '87')
  await library.click()
  const remove = button(page, 'Delete ' + name)
  await remove.click()
  await expect(remove).toHaveText('Delete?')
  await remove.click()
  await expect(button(page, name)).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(library).toHaveAccessibleName('Presets · ' + name)
})

test('A shared loop carries both banks and the mix without replacing the recipient’s draft', async ({
  page,
  context,
}) => {
  await button(page, 'Grid view').click()
  await button(page, 'Kick 2').click()
  await button(page, 'Pattern B').click()
  await button(page, 'Snare 3').click({ modifiers: ['Shift'] })
  await slider(page, 'Morph').press('ArrowLeft')
  await button(page, 'Mute Bass').click()
  await button(page, 'Share').click()
  const link = await page.getByRole('textbox', { name: 'Editable link' }).inputValue()
  expect(new URL(link).hash).toMatch(/^#[A-Za-z0-9_-]+$/)
  await page.keyboard.press('Escape')
  await button(page, /^Presets ·/).click()
  await button(page, /^Lunar Steps/).click()
  await expect(button(page, 'Presets · Lunar Steps')).toBeVisible()
  const recipient = await context.newPage()
  await recipient.goto(link)
  await expect(button(recipient, 'Presets · Solar Drift')).toBeVisible()
  await expect(slider(recipient, 'Morph')).toHaveValue('99')
  await expect(button(recipient, 'Mute Bass')).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(button(page, 'Presets · Lunar Steps')).toBeVisible()
  await button(recipient, 'Grid view').click()
  await expect(button(recipient, 'Snare 3 accent')).toHaveAttribute('aria-pressed', 'true')
  await button(recipient, 'Pattern A').click()
  await expect(button(recipient, 'Kick 2')).toHaveAttribute('aria-pressed', 'true')
  await recipient.close()
})

test('Opening a link in the current tab leaves the local draft intact', async ({ page }) => {
  await button(page, 'Share').click()
  const link = await page.getByRole('textbox', { name: 'Editable link' }).inputValue()
  await page.keyboard.press('Escape')
  await button(page, /^Presets ·/).click()
  await button(page, /^Glass Harbor/).click()
  await expect(button(page, 'Presets · Glass Harbor')).toBeVisible()

  // Меняется только фрагмент URL. В этой ветке браузер не перезапускает приложение.
  await page.goto(link)
  await expect(button(page, 'Presets · Solar Drift')).toBeVisible()
  await expect(page).toHaveURL(link)
  await page.goto('./')
  await page.reload()
  await expect(button(page, 'Presets · Glass Harbor')).toBeVisible()
})

test('An inaudible mix cannot be downloaded', async ({ page }) => {
  await button(page, 'Solo Pluck').click()
  await slider(page, 'Pluck volume').press('Home')
  await button(page, 'Export').click()
  await expect(page.getByText(/The mix is silent/)).toBeVisible()
  await expect(button(page, 'Download WAV')).toBeDisabled()
  await button(page, /^MIDI/).click()
  await expect(button(page, 'Download MIDI')).toBeDisabled()
})

for (const format of ['MIDI', 'WAV'] as const) {
  test('Download a two-bar ' + format + ' file from the export worker', async ({ page }) => {
    await button(page, 'Tempo +1').click()
    await button(page, 'Export').click()
    await button(page, new RegExp('^' + format)).click()
    await button(page, '2').click()
    const pending = page.waitForEvent('download')
    await button(page, 'Download ' + format).click()
    const download = await pending
    const extension = format === 'MIDI' ? 'mid' : 'wav'
    expect(download.suggestedFilename()).toBe('Solar-Drift-113bpm-2x.' + extension)
    const data = await readFile(await download.path())
    if (format === 'MIDI') {
      expect(data.toString('ascii', 0, 4)).toBe('MThd')
      expect(data.readUInt16BE(8)).toBe(1)
      expect(data.readUInt16BE(10)).toBe(6)
      expect(data.toString('ascii', 14, 18)).toBe('MTrk')
      expect(data.length).toBeGreaterThan(200)
    } else {
      expect(data.toString('ascii', 0, 4)).toBe('RIFF')
      expect(data.toString('ascii', 8, 12)).toBe('WAVE')
      expect(data.readUInt16LE(22)).toBe(2)
      expect(data.readUInt32LE(24)).toBe(44100)
      expect(data.readUInt16LE(34)).toBe(16)
      expect(data.length).toBe(44 + Math.round((44100 * 480) / 113) * 4)
      expect(data.subarray(44).some((b) => b !== 0)).toBe(true)
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}
