import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import { exportWav } from '../src/export.ts'
import { presets } from '../src/model.ts'
import { exportStems } from '../src/stems.ts'
import type { Song } from '../src/types.ts'

const names = ['01-Kick.wav', '02-Snare.wav', '03-Hi-hat.wav', '04-Bass.wav', '05-Pluck.wav']

async function unpack(song: Song, bars: number) {
  const source = structuredClone(song)
  const blob = await exportStems(song, bars)
  assert.deepEqual(song, source)
  assert.equal(blob.type, 'application/zip')
  const archive = Buffer.from(await blob.arrayBuffer())
  assert.equal(archive.readUInt32LE(0), 0x04034b50)
  assert.equal(archive.readUInt16LE(8), 0)
  const files = unzipSync(archive)
  assert.deepEqual(Object.keys(files), names)
  const size = Math.round((44100 * 240 * bars) / song.bpm) * 4
  return names.map((name) => {
    const wav = Buffer.from(files[name])
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
    assert.equal(wav.readUInt16LE(22), 2)
    assert.equal(wav.readUInt32LE(24), 44100)
    assert.equal(wav.readUInt16LE(34), 16)
    assert.equal(wav.readUInt32LE(40), size)
    assert.equal(wav.length, size + 44)
    return wav
  })
}

function audible(wav: Buffer) {
  return wav.subarray(44).some(Boolean)
}

test('the archive preserves level and timing for each individual track', async () => {
  const song = structuredClone(presets[0]!)
  song.morph = 32
  song.bpm = 137
  song.tracks[0].volume = 13
  const files = await unpack(song, 1)
  for (const [voice, wav] of files.entries()) {
    const solo = structuredClone(song)
    solo.tracks[voice].solo = true
    assert.ok(audible(wav))
    assert.ok(wav.equals(new Uint8Array(await exportWav(solo, 1).arrayBuffer())))
  }
})

test('global solo, mute and bar masks leave empty stems in place', async () => {
  const song = structuredClone(presets[1]!)
  song.arranged = true
  song.arrangement = [
    { morph: 0, mask: 1 },
    { morph: 100, mask: 30 },
  ]
  song.tracks[0].solo = true
  song.tracks[1].solo = true
  song.tracks[1].muted = true
  const files = await unpack(song, 2)
  assert.deepEqual(files.map(audible), [true, false, false, false, false])
  assert.ok(files[0].equals(new Uint8Array(await exportWav(song, 2).arrayBuffer())))
  song.arrangement[0].mask = 0
  assert.deepEqual((await unpack(song, 2)).map(audible), [false, false, false, false, false])
})

test('a late entrance in the last arranged bar does not shift earlier or repeat', async () => {
  const song = structuredClone(presets[0]!)
  song.bpm = 180
  song.arranged = true
  song.arrangement = Array.from({ length: 16 }, (_, i) => ({ morph: 100, mask: i === 15 ? 1 : 0 }))
  song.tracks[0].a.fill(0)
  song.tracks[0].b.fill(0)
  song.tracks[0].b[0] = 2
  const files = await unpack(song, 16)
  const last = 44 + 15 * ((44100 * 240) / 180) * 4
  assert.equal(files[0].subarray(44, last).some(Boolean), false)
  assert.ok(files[0].subarray(last).some(Boolean))
  assert.deepEqual(files.slice(1).map(audible), [false, false, false, false])
})

test('invalid bar counts are rejected before creating a zip', async () => {
  await assert.rejects(exportStems(presets[0]!, 3), RangeError)
})
