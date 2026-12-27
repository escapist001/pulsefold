import test from 'node:test'
import assert from 'node:assert/strict'
import { createHistory } from '../src/history.ts'
import { locate, padAngle, radius, playKey, readPads } from '../src/radial.ts'
import { presets } from '../src/model.ts'

test('all pad centers and the play button map to their own indices', () => {
  for (let voice = 0; voice < 5; voice++) {
    const r = radius(voice)
    for (let n = 0; n < 16; n++) {
      const a = padAngle(n)
      assert.equal(locate(r * Math.cos(a), r * Math.sin(a)), 16 * voice + n)
    }
  }
  assert.equal(locate(0, 0), playKey)
  assert.equal(locate(282, 0), -1)
  assert.equal(locate(0, -69), -1)
})

test('drag previews form a single reversible history entry', () => {
  const h = createHistory(presets[0])
  h.begin()
  for (let n = 60; n <= 180; n++) h.set({ ...h.song, bpm: n })
  h.finish()
  assert.equal(h.song.bpm, 180)
  h.undo()
  assert.equal(h.song, presets[0])
  assert.equal(h.canUndo, false)
  h.redo()
  assert.equal(h.song.bpm, 180)
})

test('cancellation keeps the redo branch intact and a new gesture replaces it', () => {
  const h = createHistory(presets[0])
  h.set(presets[1])
  h.undo()
  h.begin()
  h.set(presets[2])
  h.cancel()
  assert.equal(h.song, presets[0])
  assert.ok(h.canRedo)
  h.set(presets[3])
  assert.equal(h.canRedo, false)
  h.undo()
  assert.equal(h.song, presets[0])
})

test('morphing preserves the editable bank, including accents in a muted ring', () => {
  const song = structuredClone(presets[0])
  song.tracks[0].muted = true
  song.morph = 50
  const pads = readPads(song, 'a')
  assert.equal(pads[0].audible, false)
  assert.equal(pads[0].level, 2)
  assert.equal(pads[4].level, 1)
  assert.equal(readPads(song, 'b')[4].level, 0)
  assert.equal(pads[4].strength, readPads(song, 'b')[4].strength)
})
