import test from 'node:test'
import assert from 'node:assert/strict'
import { arrangedBars, atBar, decodeSong, encodeSong, hitsAt, mutate, presets } from '../src/model.ts'
import { createHistory } from '../src/history.ts'
import type { Song } from '../src/types.ts'

function example(count = 4): Song {
  return {
    ...structuredClone(presets[0]!),
    arranged: true,
    arrangement: Array.from({ length: count }, (_, bar) => ({
      morph: Math.round((100 * bar) / (count - 1)),
      mask: (3 * bar) % 32,
    })),
  }
}

test('the published v1 Solar Drift QR score still decodes and re-encodes byte for byte', () => {
  const part = 'AQBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnQ'
  assert.deepEqual(decodeSong(part), presets[0])
  assert.equal(encodeSong(presets[0]!), part)
  assert.equal(arrangedBars(presets[0]!), 0)
  assert.equal(atBar(presets[0]!, 1), presets[0])
})

test('enabled, bypassed and unarmed arrangements retain all bars in short editable URLs', () => {
  for (const count of [2, 4, 8, 16]) {
    const song = example(count)
    song.name = '🪩'.repeat(48)
    song.morph = 54
    for (const mode of [true, false, undefined]) {
      if (mode === undefined) delete song.arranged
      else song.arranged = mode
      const part = encodeSong(song)
      assert.equal(Buffer.from(part, 'base64url')[0], 2)
      assert.ok(part.length <= 376)
      assert.deepEqual(decodeSong(part), song)
      assert.equal(arrangedBars(song), mode ? count : 0)
      if (!mode) assert.equal(atBar(song, 1), song)
    }
  }
})

test('morph and track gates follow the bar, wrap, and never overwrite editor settings', () => {
  const song = example(2)
  song.arrangement = [
    { morph: 25, mask: 0b10001 },
    { morph: 75, mask: 0b01110 },
  ]
  song.morph = 99
  for (const lane of song.tracks) {
    lane.a[0] = 2
    lane.b[0] = 0
    lane.volume = 100
  }
  song.tracks[2]!.muted = true
  const snapshot = structuredClone(song)
  for (const bar of [0, 2, 20, -2]) {
    assert.deepEqual(
      hitsAt(atBar(song, bar), 0).map((h) => [h.voice, h.velocity]),
      [
        [0, 0.75],
        [4, 0.75],
      ],
    )
  }
  for (const bar of [1, 21, -1]) {
    assert.deepEqual(
      hitsAt(atBar(song, bar), 0).map((h) => [h.voice, h.velocity]),
      [
        [1, 0.25],
        [3, 0.25],
      ],
    )
  }
  assert.deepEqual(song, snapshot)
})

test('masked solos stay silent while an additional unmasked solo still plays', () => {
  const song = example(2)
  song.arrangement = [
    { morph: 0, mask: 0 },
    { morph: 0, mask: 0b11110 },
  ]
  song.tracks[0]!.solo = true
  song.tracks[1]!.a[0] = 2
  assert.deepEqual(hitsAt(atBar(song, 1), 0), [])
  song.tracks[1]!.solo = true
  assert.deepEqual(
    hitsAt(atBar(song, 1), 0).map((h) => h.voice),
    [1],
  )
  assert.deepEqual(hitsAt(atBar(song, 0), 0), [])
})

test('a gesture, variation, bypass and undo keep the original score and sequence independent', () => {
  const before = example()
  const history = createHistory(before)
  history.begin()
  for (const morph of [20, 40, 60]) {
    history.set({
      ...history.song,
      arrangement: history.song.arrangement!.map((section) => ({ ...section, morph })),
    })
  }
  history.finish()
  const edited = history.song
  history.set(mutate(history.song, 'a', 9))
  assert.deepEqual(history.song.arrangement, edited.arrangement)
  history.set({ ...history.song, arranged: false })
  assert.equal(arrangedBars(history.song), 0)
  history.undo()
  assert.equal(arrangedBars(history.song), 4)
  history.undo()
  assert.equal(history.song, edited)
  history.undo()
  assert.deepEqual(history.song, example())
  history.redo()
  assert.equal(atBar(history.song, 0).morph, 60)
})

test('v2 rejects truncated or padded scores, unknown modes and impossible track masks', () => {
  const part = encodeSong(example(4))
  const bytes = Buffer.from(part, 'base64url')
  const header = bytes.length - 9
  for (const [offset, byte] of [
    [0, 1],
    [0, 3],
    [header, 0xc4],
    [header, 0x82],
    [header, 0x80],
    [header + 1, 101],
    [header + 2, 32],
    [header + 8, 255],
  ]) {
    const damaged = Buffer.from(bytes)
    damaged[offset] = byte
    assert.equal(decodeSong(damaged.toString('base64url')), null)
  }
  for (let n = 0; n < part.length; n++) assert.equal(decodeSong(part.slice(0, n)), null)
  assert.equal(decodeSong(part + 'AAA'), null)
  const three = bytes.subarray(0, bytes.length - 2)
  three[header] = 0x83
  assert.equal(decodeSong(three.toString('base64url')), null)
})

test('invalid sections cannot silently wrap into different audible values when packed', () => {
  for (const n of [0, 1, 3, 5, 17]) assert.throws(() => encodeSong(example(n)), RangeError)
  for (const [morph, mask] of [
    [256, 1],
    [0, -1],
    [2.5, 3],
    [1, 32],
    [0, NaN],
  ]) {
    const song = example()
    song.arrangement![0] = { morph, mask }
    assert.throws(() => encodeSong(song), RangeError)
  }
})
