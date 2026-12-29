import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine, renderLoop } from '../src/audio.ts'
import { exportMidi, exportWav } from '../src/export.ts'
import { presets } from '../src/model.ts'
import type { Song } from '../src/types.ts'

function song(): Song {
  const score = structuredClone(presets[0]!)
  score.bpm = 120
  score.swing = 50
  score.morph = 25
  score.arranged = true
  score.arrangement = [
    { morph: 0, mask: 1 },
    { morph: 100, mask: 1 },
    { morph: 50, mask: 1 },
    { morph: 0, mask: 0 },
  ]
  const kick = score.tracks[0]!
  kick.volume = 100
  kick.a.fill(0)
  kick.b.fill(0)
  kick.a[0] = 2
  kick.b[1] = 2
  return score
}

test('the WAV follows each blend and mask, including an entirely silent last bar', async () => {
  const score = song()
  const wav = new Uint8Array(await exportWav(score, 4).arrayBuffer())
  const stride = 2 * 44_100 * 4
  assert.equal(wav.length, 44 + 4 * stride)
  // Сравниваем с независимым рендером тактов. В этой партии нет длинных хвостов.
  score.arranged = false
  score.tracks[0]!.solo = true
  for (const [bar, blend] of [0, 100, 50].entries()) {
    score.morph = blend
    const sample = new Uint8Array(await exportWav(score, 1).arrayBuffer(), 44)
    assert.ok(sample.some(Boolean))
    assert.deepEqual(wav.subarray(44 + bar * stride, 44 + (bar + 1) * stride), sample)
  }
  assert.ok(!wav.subarray(44 + 3 * stride).some(Boolean))
})

test('a late note in the final bar wraps to the start of the entire score', () => {
  const score = song()
  score.arrangement = [
    { morph: 0, mask: 0 },
    { morph: 0, mask: 1 },
  ]
  const lane = score.tracks[0]!
  lane.a.fill(0)
  lane.a[15] = 2
  const [pcm] = renderLoop(score, 2, 16000)
  assert.ok(pcm.subarray(0, 1600).some(Boolean))
  assert.ok(!pcm.subarray(16000, 48000).some(Boolean))
  assert.ok(pcm.subarray(-1600).some(Boolean))
})

test('MIDI applies the blend to velocities and preserves swung steps and silent bars', async () => {
  const midi = Buffer.from(await exportMidi(song(), 4).arrayBuffer())
  const chunk = 14 + 8 + midi.readUInt32BE(18)
  let pos = chunk + 8
  const end = pos + midi.readUInt32BE(chunk + 4)
  const notes: number[][] = []
  let tick = 0
  function readDelta() {
    let value = 0
    for (let b = 128; b >= 128;) {
      b = midi.readUInt8(pos++)
      value = value * 128 + (b & 127)
    }
    return value
  }
  while (pos < end) {
    tick += readDelta()
    const status = midi.readUInt8(pos++)
    if (status === 0xff) {
      pos++
      const length = readDelta()
      pos += length
    } else {
      if (status === 0x99) notes.push([tick, midi[pos]!, midi[pos + 1]!])
      pos += 2
    }
  }
  assert.equal(tick, 4 * 3840)
  assert.deepEqual(notes, [
    [0, 36, 127],
    [3840 + 300, 36, 127],
    [2 * 3840, 36, 64],
    [2 * 3840 + 300, 36, 64],
  ])
})

test('sixteen-bar scores are supported by both exporters', () => {
  const score = song()
  score.arrangement = Array.from({ length: 16 }, () => ({ morph: 0, mask: 1 }))
  assert.equal(exportWav(score, 16).size, 44 + 16 * 2 * 44_100 * 4)
  assert.ok(exportMidi(score, 16).size > exportMidi(score, 8).size)
  score.arranged = false
  assert.throws(() => exportWav(score, 16), RangeError)
  assert.throws(() => exportMidi(score, 16), RangeError)
})

test('playback follows audible bars across lookahead, sleep, wrap and restart', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const score = song()
  const starts: number[] = []
  let now = 0
  let audible = 0
  class Node {
    gain = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }
    pan = { value: 0 }
    connect(node: Node) {
      return node
    }
    start(at: number) {
      starts.push(at)
    }
    stop() {}
  }
  class Context {
    get currentTime() {
      return now
    }
    getOutputTimestamp() {
      return { contextTime: audible, performanceTime: performance.now() }
    }
    state = 'running'
    sampleRate = 16000
    createGain = () => new Node()
    createWaveShaper = () => new Node()
    createBufferSource = () => new Node()
    createStereoPanner = () => new Node()
    createBuffer = (_: number, size: number) => ({ getChannelData: () => new Float32Array(size) })
  }
  const old = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  Object.defineProperty(globalThis, 'AudioContext', { value: Context, configurable: true })
  const engine = new Engine(() => score)
  t.after(() => {
    engine.stop()
    if (old) Object.defineProperty(globalThis, 'AudioContext', old)
    else Reflect.deleteProperty(globalThis, 'AudioContext')
  })
  await engine.start()
  const advance = (clock: number, speaker = clock) => {
    now = clock
    audible = speaker
    t.mock.timers.tick(22)
    return engine.bar()
  }
  assert.deepEqual(starts, [0.02])
  assert.equal(advance(2.11, 1.99), 0)
  assert.equal(starts.length, 2)
  assert.ok(Math.abs(starts[1]! - 2.17625) < 1e-6)
  assert.equal(advance(2.17), 1)
  assert.equal(advance(4.01), 1)
  assert.equal(advance(4.09), 2)
  assert.equal(advance(6.08), 3)
  assert.equal(advance(8.06), 0)
  assert.equal(advance(8.06 + 2 * 103), 3)
  assert.equal(advance(8.06 + 2 * 104), 0)
  assert.equal(advance(8.06 + 2 * 105), 1)
  score.arranged = false
  assert.equal(engine.bar(), 0)
  score.arranged = true
  engine.stop()
  assert.equal(engine.bar(), 0)
  await engine.start()
  assert.equal(engine.bar(), 0)
})
