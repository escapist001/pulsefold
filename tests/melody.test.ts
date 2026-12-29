import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { atBar, decodeSong, editPitch, encodeSong, hitsAt, phrase, presets } from '../src/model.ts'
import type { Song } from '../src/types.ts'

const original = presets[0]!

test('Moving an accent keeps its strength, other patterns and tracks', () => {
  const edited = editPitch(original, 3, 'a', 0, 7)
  assert.equal(edited.tracks[3].a[0], 2)
  assert.equal(edited.tracks[3].b, original.tracks[3].b)
  assert.equal(edited.tracks[4], original.tracks[4])
  assert.equal(phrase(original, 3)[0], 0)
  for (const morph of [0, 50, 100]) {
    assert.equal(hitsAt({ ...edited, morph }, 0).find((h) => h.voice === 3)?.note, 45)
  }
  assert.equal(encodeSong(editPitch(edited, 3, 'a', 0, 0)), encodeSong(original))
})

test('Empty step, accent, erase and track locks', () => {
  const added = editPitch(original, 4, 'a', 0, 12)
  assert.equal(added.tracks[4].a[0], 1)
  const accented = editPitch(added, 4, 'a', 0, 12, true)
  assert.equal(accented.tracks[4].a[0], 2)
  assert.equal(editPitch(accented, 4, 'a', 0, 12).tracks[4].a[0], 0)
  const locked = structuredClone(added)
  locked.tracks[4].locked = true
  assert.equal(editPitch(locked, 4, 'b', 0, 7), locked)
  assert.equal(editPitch(original, 2, 'a', 0, 7), original)
  assert.equal(editPitch(original, 3, 'a', 0, 2), original)
})

test('Pitch extensions round-trip independently of arrangement and transpose with key', () => {
  const bass = editPitch(original, 3, 'a', 0, 7)
  const pluck = editPitch(original, 4, 'b', 4, 10)
  const both = editPitch(pluck, 3, 'a', 0, 7)
  for (const sample of [bass, pluck, both]) {
    for (const arranged of [true, false, undefined]) {
      const song: Song =
        arranged === undefined
          ? sample
          : {
              ...sample,
              arranged,
              arrangement: [
                { morph: 0, mask: 31 },
                { morph: 100, mask: 31 },
              ],
            }
      const code = encodeSong(song)
      assert.deepEqual(decodeSong(code), song)
      const bar = atBar({ ...song, root: 11 }, 1)
      if (sample !== pluck) assert.equal(hitsAt(bar, 0).find((h) => h.voice === 3)?.note, 54)
    }
  }
})

test('Older links remain byte-identical and malformed pitches are rejected', () => {
  const old = 'AQBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnQ'
  assert.equal(encodeSong(decodeSong(old)!), old)
  const bass = editPitch(original, 3, 'a', 0, 7)
  const packed = Buffer.from(encodeSong(bass), 'base64url')
  assert.equal(decodeSong(packed.subarray(0, -1).toString('base64url')), null)
  packed[packed.length - 1] = 255
  assert.equal(decodeSong(packed.toString('base64url')), null)
  bass.tracks[3].pitches![0] = 99
  assert.throws(() => encodeSong(bass))
})
