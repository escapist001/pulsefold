import assert from 'node:assert/strict'
import { test } from 'node:test'
import { importMidi, maxMidiBytes } from '../src/import-midi.ts'
import { exportMidi } from '../src/export.ts'
import { decodeSong, encodeSong, hitsAt, presets } from '../src/model.ts'

const end = [0, 0xff, 0x2f, 0]
const kick = [0, 0x99, 36, 102]
const file = (...tracks: number[][]) =>
  Uint8Array.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    Number(tracks.length > 1),
    0,
    tracks.length,
    0,
    24,
    ...tracks.flatMap((t) => [77, 84, 114, 107, 0, 0, 0, t.length, ...t]),
  ])
const read = (events: number[]) => importMidi(file([...events, ...end]), 'test.mid')

test('a swung Pulsefold MIDI file restores the five voices, tempo, grid and phrase', async () => {
  for (const preset of presets) {
    const source = structuredClone(preset)
    source.swing = 60
    for (const track of source.tracks) track.volume = 100
    const bytes = new Uint8Array(await exportMidi(source, 1).arrayBuffer())
    const copy = importMidi(bytes, 'Loop.mid')
    assert.deepEqual(decodeSong(encodeSong(copy)), copy)
    assert.equal(copy.bpm, source.bpm)
    assert.equal(copy.name, 'Loop')
    for (const [voice, lane] of copy.tracks.entries()) {
      assert.deepEqual(lane.a, source.tracks[voice].a)
      assert.deepEqual(lane.a, lane.b)
      assert.notEqual(lane.a, lane.b)
    }
    for (let step = 0; step < 16; step++) {
      assert.deepEqual(
        hitsAt(copy, step).map((hit) => hit.note),
        hitsAt(source, step).map((hit) => hit.note),
      )
    }
  }
})

test('type 0 imports running status, keeps the strongest velocity and skips note-offs', () => {
  const song = read([
    0,
    0xc0,
    38,
    0,
    0xd0,
    1,
    0,
    0xf0,
    2,
    1,
    0xf7,
    ...kick,
    1,
    35,
    40,
    4,
    38,
    99,
    7,
    46,
    87,
    6,
    38,
    0,
    0,
    0x89,
    36,
    90,
    4,
    0x90,
    48,
    101,
    1,
    64,
    86,
  ])
  assert.equal(song.bpm, 120)
  assert.deepEqual(
    song.tracks.map((t) => t.a.flatMap((level, i) => (level ? [[level, i]] : []))),
    [[[2, 0]], [[1, 1]], [[1, 2]], [[2, 4]], [[1, 4]]],
  )
})

test('type 1 selects two earliest sounding bars across tracks and respects a byte offset', () => {
  const midi = file(
    [0x83, 0, 0x99, 36, 101, 96, 42, 100, ...end],
    [0x81, 64, 0x99, 38, 91, ...end],
    [96, 0x99, 42, 110, ...end],
    [96, 0x99, 35, 110, ...end],
  )
  const larger = new Uint8Array(midi.length + 6)
  larger.set(midi, 4)
  const song = importMidi(larger.subarray(4, -2), 'mix.MIDI')
  assert.deepEqual(
    song.tracks.map((t) => t.a[0]),
    [2, 0, 2, 0, 0],
  )
  assert.deepEqual(
    song.tracks.map((t) => t.b[0]),
    [0, 1, 0, 0, 0],
  )
})

test('the first tempo is clamped and filenames become shareable titles', () => {
  assert.equal(read([0, 255, 81, 3, 0, 0, 1, ...kick]).bpm, 180)
  assert.equal(read([0, 255, 81, 3, 255, 255, 255, ...kick]).bpm, 60)
  const midi = file([...kick, ...end])
  for (const name of ['', '.mid', '../<>\u202e.mid', 'a'.repeat(80) + '.midi', 'D:\\foo\\Пульс.MID']) {
    const song = importMidi(midi, name)
    assert.deepEqual(decodeSong(encodeSong(song)), song)
    assert.ok(song.name.length <= 30)
  }
  assert.equal(importMidi(midi, 'D:\\foo\\Пульс.MID').name, 'Пульс')
})

test('invalid headers, truncation, cross-track data and oversized input are rejected', () => {
  const ok = file([...kick, ...end])
  for (let length = 0; length < ok.length; length++) {
    assert.throws(() => importMidi(ok.subarray(0, length), 'a'))
  }
  for (const [i, n] of [
    [0, 0],
    [4, 255],
    [9, 2],
    [11, 0],
    [11, 2],
    [12, 129],
    [13, 0],
    [14, 0],
    [21, 255],
  ]) {
    assert.throws(() => importMidi(ok.with(i, n), 'a'))
  }
  assert.throws(() => importMidi(new Uint8Array(maxMidiBytes + 1), 'big'))
  assert.throws(() => importMidi(file([...kick, 0, 0xff, 1, 20], [...kick, ...end]), 'a'))
  assert.throws(() => importMidi(file([...kick, ...end, 0]), 'a'))
})

test('rejects broken running status, invalid times, unsupported signatures and silence', () => {
  for (const events of [
    [],
    [0, 0x90, 36, 0],
    [0, 35, 99, ...kick],
    [0xff, 0xff, 0xff, 0xff, ...kick],
    [0, 0xff, 0x51, 3, 0, 0, 0, ...kick],
    [0, 255, 88, 4, 3, 2, 24, 8, ...kick],
    [...kick, 0, 255, 1, 0, 0, 36, 74],
    [...kick, 0, 0xf1],
    [0, 0x90, 128, 1],
    [0, 0x90, 35, 255],
    [0, 0xf7, 0x81, 0, ...kick],
  ])
    assert.throws(() => read(events))
})
