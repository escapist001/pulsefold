import assert from 'node:assert/strict'
import test from 'node:test'
import { atBar, decodeSong, encodeSong, hitsAt, presets } from '../src/model.ts'
import { rhythm, withRhythm } from '../src/rhythm.ts'
import { steps } from '../src/types.ts'

// У любых двух отрезков кольца одной длины число ударов отличается
// максимум на единицу, даже если отрезок пересекает границу такта.
function balanced(pattern: boolean[]) {
  const sums = pattern.map(() => 0)
  for (let length = 0; length < pattern.length; length++) {
    for (let start = 0; start < pattern.length; start++) {
      sums[start] += Number(pattern[(start + length) % pattern.length])
    }
    assert.ok(Math.max(...sums) - Math.min(...sums) <= 1)
  }
}

test('all hit counts, accents and clockwise rotations keep both Euclidean cycles balanced', () => {
  for (let hits = 1; hits <= steps; hits++) {
    for (let accents = 0; accents <= hits; accents++) {
      const base = rhythm(hits, 0, accents)
      assert.equal(base.length, 16)
      assert.ok(base.every((n) => n === 0 || n === 1 || n === 2))
      assert.equal(base.filter(Boolean).length, hits)
      assert.equal(base.filter((n) => n === 2).length, accents)
      assert.equal(base[0], accents ? 2 : 1)
      balanced(base.map(Boolean))
      balanced(base.filter(Boolean).map((n) => n === 2))
      for (let offset = 0; offset < steps; offset++) {
        const notes = rhythm(hits, offset, accents)
        assert.deepEqual(notes.slice(offset).concat(notes.slice(0, offset)), base)
      }
    }
  }
})

test('four-on-the-floor with alternating accents can cross the end of the bar', () => {
  assert.deepEqual(rhythm(4, 15, 2), [0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2])
})

test('invalid inputs cannot create fractional steps or extra accents', () => {
  for (const n of [0, -1, 17, 1.5, NaN, Infinity]) assert.throws(() => rhythm(n, 0, 0), RangeError)
  for (const n of [-1, 16, 0.5, NaN, Infinity]) assert.throws(() => rhythm(4, n, 0), RangeError)
  for (const n of [-1, 5, 0.5, NaN, Infinity]) assert.throws(() => rhythm(4, 0, n), RangeError)
})

test('applying a rhythm replaces only one bank and keeps history independent of the draft', () => {
  const song = structuredClone(presets[0])
  Object.assign(song.tracks[3], { volume: 39, muted: true, solo: true })
  const before = structuredClone(song)
  const notes = rhythm(7, 3, 4)
  const next = withRhythm(song, 3, 'b', notes)
  assert.notEqual(next, song)
  assert.equal(next.tracks[3].a, song.tracks[3].a)
  for (const i of [0, 1, 2, 4]) assert.equal(next.tracks[i], song.tracks[i])
  assert.deepEqual(song, before)
  before.tracks[3].b = notes.slice()
  notes.fill(0)
  assert.deepEqual(next, before)
  assert.equal(withRhythm(next, 3, 'b', rhythm(7, 3, 4)), next)
})

test('locked tracks, missing rows and malformed drafts leave the original song untouched', () => {
  const song = structuredClone(presets[0])
  song.tracks[1].locked = true
  const notes = rhythm(9, 15, 2)
  for (const i of [-1, 1, 5]) assert.equal(withRhythm(song, i, 'a', notes), song)
  for (const bad of [[], notes.slice(1), Array(16), [...notes.slice(1), 3], [...notes.slice(1), NaN]]) {
    assert.equal(withRhythm(song, 0, 'a', bad), song)
  }
})

test('shared loops and arrangements play the generated accents and rests on the original instrument', () => {
  const song = structuredClone(presets[0])
  song.tracks[2].volume = 100
  const a = rhythm(5, 0, 2)
  const b = rhythm(9, 13, 3)
  const loop = withRhythm(withRhythm(song, 2, 'a', a), 2, 'b', b)
  assert.deepEqual(decodeSong(encodeSong(loop)), loop)
  const arranged = {
    ...loop,
    arranged: true,
    arrangement: [
      { mask: 31, morph: 0 },
      { mask: 31, morph: 100 },
    ],
  }
  const restored = decodeSong(encodeSong(arranged))
  assert.ok(restored)
  assert.deepEqual(restored, arranged)
  for (const [bar, notes] of [a, b].entries()) {
    const section = atBar(restored, bar)
    for (const [step, level] of notes.entries()) {
      const hat = hitsAt(section, step).find((event) => event.voice === 2)
      if (level === 0) assert.equal(hat, undefined)
      else assert.deepEqual(hat, { voice: 2, step, velocity: level === 2 ? 1 : 0.72, note: 42 })
    }
  }
})
