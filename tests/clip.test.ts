import test from 'node:test'
import assert from 'node:assert/strict'
import { clipFile, clipFormats, clipPosition, clipRate, clipScore, clipTime, fps } from '../src/clip.ts'
import { presets, stepSeconds, atBar, hitsAt } from '../src/model.ts'
import { renderLoop } from '../src/audio.ts'

test('clip timing follows swing on every beat and covers exactly the PCM, including a partial frame', () => {
  const song = { ...presets[0], swing: 59, bpm: 173 }
  const score = clipScore(song, 4)
  assert.equal(score.cells.length, 64)
  const [left, right] = renderLoop(song, 4, clipRate)
  assert.equal(left.length, right.length)
  assert.equal(score.seconds, left.length / clipRate)
  assert.ok((score.frames - 1) / fps < score.seconds)
  assert.ok(score.frames / fps >= score.seconds)
  for (let i = 0; i < 64; i++) {
    const cell = score.cells[i]
    assert.equal(cell.duration, stepSeconds(song, i % 16))
    const pos = clipPosition(score, cell.time + 0.00001)
    assert.equal(pos.bar, Math.floor(i / 16))
    assert.equal(pos.step, i % 16)
    assert.equal(clipPosition(score, cell.time + cell.duration - 0.00001).step, i % 16)
  }
  assert.equal(clipPosition(score, score.seconds).step, 15)
  assert.equal(clipPosition(score, -1).step, 0)
  assert.throws(() => clipScore(song, 16))
})

test('16 bars keep their A/B blends, voice masks and solo state in the film', () => {
  const song = structuredClone(presets[0])
  song.arrangement = Array.from({ length: 16 }, (_, i) => ({
    morph: Math.round((i / 15) * 100),
    mask: i === 1 ? 0 : 31,
  }))
  song.arranged = true
  song.tracks[0].solo = true
  const score = clipScore(song, 1)
  assert.equal(score.bars, 16)
  assert.ok(!score.silent)
  for (let bar = 0; bar < 16; bar++) {
    const pattern = clipPosition(score, ((bar + 0.1) * 240) / song.bpm).pattern
    assert.deepEqual(
      pattern.map((c) => c.hits),
      Array.from({ length: 16 }, (_, i) => hitsAt(atBar(song, bar), i)),
    )
    assert.ok(pattern.every((cell) => cell.hits.every((hit) => hit.voice === 0)))
    if (bar === 1) assert.ok(pattern.every((cell) => cell.hits.length === 0))
  }
  song.tracks[0].muted = true
  assert.equal(clipScore(song, 1).silent, true)
})

test('decay is deterministic when jumping across bars, including the wraparound', () => {
  const song = structuredClone(presets[0])
  for (const lane of song.tracks) lane.a.fill(0)
  song.tracks[4].a[15] = 2
  const score = clipScore(song, 1)
  const start = clipPosition(score, 0)
  assert.ok(start.energy[4] > 0 && start.energy[4] < 1)
  assert.equal(start.tones[4], hitsAt(song, 15)[0].note)
  assert.equal(start.energy[0], 0)
  assert.ok(clipPosition(score, score.cells[15].time).energy[4] > start.energy[4])
  assert.equal(clipPosition(score, 1.56).energy[4], 0)
  assert.deepEqual(start, clipPosition(score, 0))
})

test('output sizes, timecode rollover and portable file names', () => {
  assert.deepEqual(clipFormats['9:16'], [1080, 1920])
  assert.deepEqual(clipFormats['16:9'], [1920, 1080])
  assert.equal(clipTime(59.99), '1:00.0')
  assert.equal(clipTime(2.12), '0:02.1')
  const settings = { title: '', artist: '', style: 'bloom', format: '9:16' } as const
  assert.equal(clipFile('../Цветение - Jazz', settings), 'Цветение-Jazz-bloom-9x16')
  assert.equal(clipFile('///', settings), 'Pulsefold-bloom-9x16')
})
