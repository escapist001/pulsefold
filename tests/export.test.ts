import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { test } from 'node:test'
import { renderLoop } from '../src/audio.ts'
import { exportMidi, exportWav } from '../src/export.ts'
import { hitsAt } from '../src/model.ts'
import { steps, voices, type Song } from '../src/types.ts'

function fixture(): Song {
  return {
    name: 'Этюд',
    preset: 0,
    bpm: 137,
    swing: 37,
    morph: 0,
    root: 4,
    tracks: voices.map(() => ({
      a: Array.from({ length: steps }, (_, i) => (i === 0 ? 2 : Number(i === 1 || i === 15))),
      b: Array.from({ length: steps }, (_, i) => Number(i === 4)),
      volume: 100,
      muted: false,
      solo: false,
      locked: false,
    })),
  }
}

// Читаем сам файл по полям и границам чанков, без вызова внутренних функций кодера.
async function readMidi(blob: Blob) {
  assert.equal(blob.type, 'audio/midi')
  const bytes = Buffer.from(await blob.arrayBuffer())
  assert.equal(bytes.toString('ascii', 0, 4), 'MThd')
  assert.equal(bytes.readUInt32BE(4), 6)
  assert.equal(bytes.readUInt16BE(8), 1)
  const ppq = bytes.readUInt16BE(12)
  assert.ok(ppq > 0 && ppq < 0x8000)
  let pos = 14
  function readVLQ() {
    let value = 0
    for (let i = 0; i < 4; i++) {
      const byte = bytes.readUInt8(pos++)
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
    throw new Error('Invalid MIDI variable length quantity')
  }
  const tracks = Array.from({ length: bytes.readUInt16BE(10) }, () => {
    assert.equal(bytes.toString('ascii', pos, pos + 4), 'MTrk')
    const end = pos + 8 + bytes.readUInt32BE(pos + 4)
    pos += 8
    let tick = 0
    let name = ''
    let tempo = 0
    let signature: number[] = []
    let program: number | undefined
    const notes: { tick: number; channel: number; key: number; velocity: number }[] = []
    const held = new Map<number, number>()
    while (pos < end) {
      tick += readVLQ()
      const status = bytes.readUInt8(pos++)
      if (status === 0xff) {
        const type = bytes.readUInt8(pos++)
        const length = readVLQ()
        const data = bytes.subarray(pos, pos + length)
        pos += length
        if (type === 3) name = data.toString('utf8')
        if (type === 0x51) tempo = data.readUIntBE(0, 3)
        if (type === 0x58) signature = [...data]
        if (type === 0x2f) {
          assert.equal(length, 0)
          assert.equal(pos, end)
          assert.equal(held.size, 0)
          return { name, tempo, signature, program, notes, tick }
        }
      } else if ((status & 0xf0) === 0xc0) {
        program = bytes.readUInt8(pos++)
      } else {
        const channel = status & 15
        const key = bytes.readUInt8(pos++)
        const velocity = bytes.readUInt8(pos++)
        assert.ok(key < 128 && velocity < 128)
        if ((status & 0xf0) === 0x90) {
          assert.ok(velocity > 0 && !held.has(key))
          notes.push({ tick, channel, key, velocity })
          held.set(key, tick)
        } else {
          assert.equal(status & 0xf0, 0x80)
          assert.ok(held.has(key) && held.get(key)! < tick)
          held.delete(key)
        }
      }
    }
    throw new Error('Missing end-of-track')
  })
  assert.equal(pos, bytes.length)
  return { ppq, tracks }
}

test('MIDI preserves the bar grid, swing, instrument channels and accents over eight bars', async () => {
  const song = fixture()
  const { ppq, tracks } = await readMidi(exportMidi(song, 8))
  assert.deepEqual(
    tracks.map((t) => t.name),
    [song.name, ...voices],
  )
  assert.equal(tracks[0]!.tempo, Math.round(60_000_000 / song.bpm))
  assert.deepEqual(tracks[0]!.signature, [4, 2, 24, 8])
  assert.ok(tracks.every((t) => t.tick === 32 * ppq))
  assert.deepEqual(
    tracks.slice(4).map((t) => t.program),
    [38, 12],
  )
  for (const [voice, part] of tracks.slice(1).entries()) {
    assert.equal(part.notes.length, 24)
    const channel = [9, 9, 9, 0, 1][voice]
    assert.ok(part.notes.every((n) => n.channel === channel))
    if (voice < 3) assert.equal(part.notes[0]!.key, [36, 38, 42][voice])
    assert.equal(part.notes[0]!.velocity, 127)
    assert.ok(part.notes[1]!.velocity < 127)
    for (let b = 0; b < 8; b++) {
      const expected = [0, 1 + 37 / 200, 15 + 37 / 200].map(
        (step) => b * ppq * 4 + Math.round((step * ppq) / 4),
      )
      assert.deepEqual(
        part.notes.slice(3 * b, 3 * b + 3).map((n) => n.tick),
        expected,
      )
    }
  }
})

test('MIDI reflects the heard mix and retains empty lanes for muted instruments', async () => {
  const song = fixture()
  song.morph = 65
  song.tracks[0]!.muted = true
  song.tracks[4]!.solo = true
  song.tracks[4]!.volume = 39
  const { tracks } = await readMidi(exportMidi(song, 1))
  assert.ok(tracks.slice(0, 5).every((t) => t.notes.length === 0))
  const expected = [0, 1, 4, 15].flatMap((step) => hitsAt(song, step))
  assert.equal(expected.length, 4)
  assert.deepEqual(
    tracks[5]!.notes.map((n) => [n.key, n.velocity]),
    expected.map((hit) => [hit.note, Math.round(hit.velocity * 127)]),
  )
})

test('WAV has exact duration and interleaves the rendered channels within PCM16 precision', async () => {
  const song = fixture()
  const blob = exportWav(song, 2)
  assert.equal(blob.type, 'audio/wav')
  const wav = Buffer.from(await blob.arrayBuffer())
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(4), wav.length - 8)
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ')
  assert.equal(wav.readUInt32LE(16), 16)
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 2)
  assert.equal(wav.readUInt32LE(24), 44100)
  assert.equal(wav.readUInt32LE(28), 176400)
  assert.equal(wav.readUInt16LE(32), 4)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.toString('ascii', 36, 40), 'data')
  assert.equal(wav.readUInt32LE(40), wav.length - 44)
  const frames = Math.round((44100 * 480) / song.bpm)
  assert.equal(wav.length, 44 + 4 * frames)
  const [left, right] = renderLoop(song, 2, 44100)
  let peak = 0
  let error = 0
  for (let i = 0; i < frames; i++) {
    const l = wav.readInt16LE(44 + 4 * i) / 32768
    const r = wav.readInt16LE(46 + 4 * i) / 32768
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    error = Math.max(error, Math.abs(l - left[i]!), Math.abs(r - right[i]!))
  }
  assert.ok(peak > 0.01)
  assert.ok(error <= 1 / 32768)
})

test('Invalid bar counts fail before rendering', () => {
  for (const bars of [NaN, 0, 0.5, 3, 64]) {
    assert.throws(() => exportWav(fixture(), bars), RangeError)
    assert.throws(() => exportMidi(fixture(), bars), RangeError)
  }
})
