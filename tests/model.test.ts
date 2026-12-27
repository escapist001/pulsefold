import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeSong, encodeSong, hitsAt, mutate, presets, stepSeconds, velocityAt } from '../src/model.ts'
import { steps, voices } from '../src/types.ts'

function example() {
  return structuredClone(presets[0]!)
}

test('the six starting points have independent, playable banks for every voice', () => {
  assert.equal(presets.length, 6)
  assert.equal(new Set(presets.map((song) => song.name)).size, 6)
  assert.equal(presets[0]!.bpm, 112)
  assert.equal(presets[0]!.morph, 0)
  presets.forEach((song, index) => {
    assert.equal(song.preset, index)
    assert.equal(song.tracks.length, voices.length)
    for (const track of song.tracks) {
      assert.notDeepEqual(track.a, track.b)
      for (const row of [track.a, track.b]) {
        assert.equal(row.length, steps)
        assert.ok(row.some(Boolean))
        assert.ok(row.every((v) => [0, 1, 2].includes(v)))
      }
    }
  })
})

test('morph interpolates each hit continuously, including rests and accents', () => {
  const track = example().tracks[0]!
  track.a = [0, 1, 2, 1]
  track.b = [2, 1, 0, 2]
  assert.equal(velocityAt(track, 0, 0), 0)
  assert.equal(velocityAt(track, 0, 100), 1)
  assert.equal(velocityAt(track, 0, 25), 0.25)
  assert.equal(velocityAt(track, 1, 50), 0.72)
  assert.equal(velocityAt(track, 2, 25), 0.75)
  assert.equal(velocityAt(track, 3, 50), 0.86)
})

test('mute wins over solo, solo is additive and gain is applied once', () => {
  const song = example()
  for (const track of song.tracks) {
    track.a[0] = 2
    track.b[0] = 0
    track.volume = 80
  }
  song.morph = 50
  assert.deepEqual(hitsAt(song, 0).slice(0, 3), [
    { voice: 0, step: 0, velocity: 0.4, note: 36 },
    { voice: 1, step: 0, velocity: 0.4, note: 38 },
    { voice: 2, step: 0, velocity: 0.4, note: 42 },
  ])
  song.tracks[0]!.solo = true
  song.tracks[2]!.solo = true
  assert.deepEqual(
    hitsAt(song, 0).map((h) => h.voice),
    [0, 2],
  )
  song.tracks[2]!.muted = true
  assert.deepEqual(
    hitsAt(song, 0).map((h) => h.voice),
    [0],
  )
  song.tracks[0]!.volume = 0
  assert.deepEqual(hitsAt(song, 0), [])
  song.morph = 100
  song.tracks[0]!.volume = 100
  assert.deepEqual(hitsAt(song, 0), [])
})

test('even newly painted steps remain in the transposed pentatonic scale', () => {
  for (const song of structuredClone(presets)) {
    song.tracks.forEach((lane) => lane.a.fill(2))
    for (let root = 0; root < 12; root++) {
      song.root = root
      for (let step = 0; step < steps; step++) {
        const notes = hitsAt(song, step).map((hit) => hit.note)
        assert.deepEqual(notes.slice(0, 3), [36, 38, 42])
        for (const voice of [3, 4]) {
          const base = voice === 3 ? 36 : 60
          assert.ok([0, 3, 5, 7, 10, 12].includes(notes[voice]! - base - root))
        }
      }
    }
  }
})

test('swing delays alternate notes without changing the bar duration', () => {
  const song = example()
  for (let bpm = 60; bpm <= 180; bpm++) {
    song.bpm = bpm
    for (const swing of [0, 23, 60]) {
      song.swing = swing
      let length = 0
      for (let i = 0; i < steps; i++) length += stepSeconds(song, i)
      assert.ok(Math.abs(length - 240 / bpm) < 1e-12)
      assert.equal(stepSeconds(song, 0), (15 / bpm) * (1 + swing / 200))
      assert.ok(stepSeconds(song, 1) <= stepSeconds(song, 0))
    }
  }
})

test('the same seed reproduces a variation without mutating editor history or templates', () => {
  const original = structuredClone(presets)
  const song = example()
  song.tracks[2]!.locked = true
  song.tracks[4]!.solo = true
  for (const bank of ['a', 'b'] as const) {
    const other = bank === 'a' ? 'b' : 'a'
    for (const seed of [0, 1, 11, 123, 987654321, 0xffffffff]) {
      const before = structuredClone(song)
      const next = mutate(song, bank, seed)
      assert.deepEqual(song, before)
      assert.deepEqual(next, mutate(song, bank, seed))
      next.tracks.forEach((lane, i) => {
        const source = song.tracks[i]!
        if (source.locked) assert.deepEqual(lane, source)
        else assert.notDeepEqual(lane[bank], source[bank])
        assert.deepEqual(lane[other], source[other])
        assert.equal(lane.solo, source.solo)
        assert.ok(lane[bank].some(Boolean))
        lane.a.fill(0)
        lane.b.fill(0)
      })
      assert.deepEqual(song, before)
    }
  }
  assert.notDeepEqual(mutate(song, 'a', 1), mutate(song, 'a', 2))
  assert.deepEqual(presets, original)
})

test('every preset fits in a short URL and round-trips with both banks', () => {
  for (const song of presets) {
    const part = encodeSong(song)
    assert.match(part, /^[A-Za-z0-9_-]{1,100}$/)
    assert.deepEqual(decodeSong(part), song)
  }
})

test('round-trip retains the full mixer, international text and extreme settings', () => {
  const song = example()
  song.name = 'Облако 🌕 日本語'
  song.morph = 100
  song.root = 11
  song.swing = 60
  song.bpm = 180
  song.tracks.forEach((lane, i) => {
    lane.muted = i % 2 === 0
    lane.locked = i === 4
    lane.solo = i > 1
    lane.volume = i * 25
    lane.a.fill(0)
    lane.b.fill(2)
  })
  assert.deepEqual(decodeSong(encodeSong(song)), song)
  song.name = '🎵'.repeat(48)
  assert.deepEqual(decodeSong(encodeSong(song)), song)
})

test('malformed, truncated and oversized fragments are rejected', () => {
  const valid = encodeSong(example())
  for (const value of ['', '#', '/0', valid + '=', valid + 'AAA', 'x'.repeat(10000)]) {
    assert.equal(decodeSong(value), null)
  }
  for (let n = 1; n < valid.length; n++) assert.equal(decodeSong(valid.slice(0, n)), null)
})

test('untrusted links cannot inject illegal flags, step codes or invalid UTF-8', () => {
  const bytes = Buffer.from(encodeSong(example()), 'base64url')
  for (const [offset, byte] of [
    [0, 2],
    [1, 6],
    [2, 59],
    [2, 181],
    [3, 61],
    [4, 101],
    [5, 12],
    [6, 0],
    [7, 101],
    [8, 8],
    [9, 3],
    [56, 192],
    [57, 255],
  ] as const) {
    const damaged = Buffer.from(bytes)
    damaged[offset] = byte
    assert.equal(decodeSong(damaged.toString('base64url')), null)
  }
  for (const name of ['', ' ', 'a'.repeat(49), '<svg>', 'x\ny', '\u202eabc']) {
    assert.equal(decodeSong(encodeSong({ ...example(), name })), null)
  }
})
