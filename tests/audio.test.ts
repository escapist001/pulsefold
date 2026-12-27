import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Engine, renderLoop } from '../src/audio.ts'
import { presets, stepSeconds } from '../src/model.ts'
import type { Song } from '../src/types.ts'

function blank(): Song {
  const song = structuredClone(presets[0]!)
  song.bpm = 120
  for (const track of song.tracks) {
    track.a.fill(0)
    track.b.fill(0)
  }
  return song
}

test('repeating a score produces identical stereo PCM, even with noise and swing', () => {
  const song = { ...presets[0]!, morph: 32, bpm: 137, swing: 60 }
  const [left, right] = renderLoop(song, 2, 44100)
  assert.equal(left.length, Math.round((44100 * 480) / 137))
  assert.equal(left.length, right.length)
  assert.notDeepEqual(left, right)
  assert.deepEqual(renderLoop(song, 2, 44100), [left, right])
  for (const channel of [left, right]) {
    assert.ok(channel.every((x) => Math.abs(x) < 1))
    assert.ok(channel.some((x) => Math.abs(x) > 0.4))
  }
})

test('all voices produce sound in isolation, mute yields digital silence', () => {
  const song = blank()
  for (const track of song.tracks) {
    track.a[0] = 2
    const [left] = renderLoop(song, 1, 22050)
    assert.ok(left.some((x) => Math.abs(x) > 0.01))
    track.muted = true
  }
  assert.ok(renderLoop(song, 1, 22050).every((channel) => channel.every((x) => x === 0)))
})

test('swing shifts the offbeat by exactly the duration of the first step', () => {
  const song = blank()
  song.swing = 60
  song.tracks[0]!.a[1] = 2
  const [left] = renderLoop(song, 1, 48000)
  const onset = Math.round(stepSeconds(song, 0) * 48000)
  assert.equal(
    left.findIndex((x) => x !== 0),
    onset + 1,
  )
})

test('a late pluck and its multiple echoes wrap around the seam', () => {
  const song = blank()
  song.tracks[4]!.a[15] = 2
  const rate = 16000
  const [loop] = renderLoop(song, 1, rate)
  const [doubleLoop] = renderLoop(song, 2, rate)
  assert.ok(loop.slice(0, 1000).some((x) => Math.abs(x) > 0.01))
  for (let i = 0; i < doubleLoop.length; i++) {
    assert.ok(Math.abs(doubleLoop[i]! - loop[i % loop.length]!) < 1e-6)
  }
})

test('invalid durations and sample rates are rejected before allocation', () => {
  for (const [bars, rate] of [
    [0, 44100],
    [1.5, 48000],
    [1, Infinity],
    [1, 0],
  ] as const) {
    assert.throws(() => renderLoop(presets[0]!, bars, rate), RangeError)
  }
})

// Системные часы теста и часы звуковой карты двигаются независимо, как в браузере.
function fakeAudio(t: TestContext, song: Song) {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const starts: number[] = []
  const stops: number[] = []
  const targets: number[] = []
  const clock: { now: number; audible?: number } = { now: 0 }
  const recordings: { buffer?: object; gain?: number }[] = []
  const param = () => ({
    value: 0,
    setTargetAtTime(value: number) {
      targets.push(value)
    },
    setValueAtTime() {},
    linearRampToValueAtTime() {},
  })
  class Node {
    buffer?: object
    next?: Node
    gain = param()
    pan = param()
    connect(node: Node) {
      this.next = node
      return node
    }
    disconnect() {}
    start(at: number) {
      starts.push(at)
      recordings.push({ buffer: this.buffer, gain: this.next?.gain.value })
    }
    stop(at: number) {
      stops.push(at)
    }
  }
  class Context {
    get currentTime() {
      return clock.now
    }
    getOutputTimestamp() {
      return { contextTime: clock.audible, performanceTime: performance.now() }
    }
    state = 'running'
    destination = new Node()
    sampleRate = 16000
    createGain() {
      return new Node()
    }
    createWaveShaper() {
      return new Node()
    }
    createStereoPanner() {
      return new Node()
    }
    createBufferSource() {
      return new Node()
    }
    createBuffer(_: number, size: number) {
      return { getChannelData: () => new Float32Array(size) }
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous)
    else Reflect.deleteProperty(globalThis, 'AudioContext')
  })

  const engine = new Engine(() => song)
  t.after(() => engine.stop())
  return { engine, clock, starts, stops, targets, recordings }
}

test('transport honors the audio clock, cancels stale starts and stops scheduled taps', async (t) => {
  const song = blank()
  song.tracks[0]!.a.fill(2)
  const { engine, clock, starts, stops } = fakeAudio(t, song)
  const pending = engine.start()
  engine.stop()
  await pending
  assert.equal(engine.position(), -1)
  assert.equal(starts.length, 0)
  await engine.start()
  assert.equal(starts.length, 1)
  const first = starts[0]!
  clock.now = first + stepSeconds(song, 0) / 2
  t.mock.timers.tick(22)
  assert.ok(Math.abs(engine.position() - 0.5) < 1e-6)
  assert.equal(starts[1], first + stepSeconds(song, 0))

  clock.now = first + 200
  t.mock.timers.tick(22)
  assert.ok(starts.length <= 4, 'sleeping for many bars must not cause a burst')
  assert.ok(engine.position() < 0.0001)
  await engine.preview(4)
  assert.ok(starts.some((at) => at > clock.now + 0.5))
  engine.stop()
  assert.equal(stops.length, starts.length)
  assert.ok(stops.every((at) => at >= clock.now && at < clock.now + 0.02))
  assert.equal(engine.position(), -1)
  t.mock.timers.tick(200)
  assert.equal(stops.length, starts.length)
})

for (const mode of ['mute', 'solo', 'zero volume']) {
  test(`${mode} cuts scheduled pluck echoes without disabling independent preview`, async (t) => {
    const song = blank()
    song.bpm = 60
    song.tracks[4]!.a[0] = 2
    const { engine, clock, starts, stops, targets } = fakeAudio(t, song)
    await engine.start()
    clock.now = 0.06
    const count = starts.length
    assert.ok(starts.some((at) => at > 2))
    const pluck = song.tracks[4]!
    pluck.volume = 15
    engine.syncMix()
    assert.equal(targets.length, count)
    assert.ok(targets.every((value) => value > 0 && value <= 0.15))
    await engine.preview(4)
    assert.equal(starts.length, count * 2)
    if (mode === 'mute') pluck.muted = true
    else if (mode === 'solo') song.tracks[1]!.solo = true
    else pluck.volume = 0
    if (mode === 'solo') t.mock.timers.tick(22)
    else engine.syncMix()
    assert.equal(stops.length, count)
    for (const [i, stop] of stops.entries()) {
      if (starts[i]! > clock.now) assert.equal(stop, clock.now)
      else assert.ok(stop > clock.now && stop - clock.now < 0.02)
    }
    engine.stop()
    assert.equal(stops.length, starts.length)
  })
}

test('overdub uses the swung midpoint and skips only the next unqueued attack', async (t) => {
  const song = blank()
  song.bpm = 60
  song.swing = 60
  const { engine, clock, starts } = fakeAudio(t, song)
  assert.equal(engine.overdub(0, true), -1)
  await engine.start()
  assert.equal(engine.overdub(5, true), -1)
  const duration = stepSeconds(song, 0)
  clock.now = 0.02 + duration * 0.49
  assert.equal(engine.overdub(3, false), 0)
  clock.now = 0.02 + duration * 0.51
  assert.equal(engine.overdub(0, true), 1)
  assert.equal(starts.at(-1), clock.now)
  assert.equal(song.tracks[0]!.a[1], 0, 'model belongs to the caller')
  song.tracks[0]!.a[1] = 2
  song.tracks[3]!.a[1] = 1
  clock.now = 0.02 + duration - 0.06
  t.mock.timers.tick(22)
  assert.equal(starts.length, 3, 'a different voice on the same step still plays')
  clock.now += 4
  t.mock.timers.tick(22)
  assert.equal(starts.length, 5, 'both notes play on the next bar')
  engine.stop()
  assert.equal(engine.overdub(3, true), -1)
})

test('overdub replaces a queued note and its echoes, retaining earlier echoes and other voices', async (t) => {
  const song = blank()
  song.swing = 0
  song.tracks[4]!.a[0] = 2
  song.tracks[4]!.a[3] = 1
  song.tracks[0]!.a[3] = 2
  const { engine, clock, starts, stops, recordings } = fakeAudio(t, song)
  await engine.start()
  clock.now = 0.35
  t.mock.timers.tick(22)
  assert.equal(starts.length, 13)
  assert.equal(engine.overdub(4, true), 3)
  assert.deepEqual(stops, Array(6).fill(clock.now))
  assert.equal(starts[13], clock.now)
  assert.ok(recordings[13]!.buffer)
  assert.equal(recordings[13]!.buffer, recordings[7]!.buffer)
  assert.ok(recordings[13]!.gain! > recordings[7]!.gain!)
  assert.equal(song.tracks[4]!.a[3], 1, 'accent is previewed without changing the model')
})

test('overdub monitors the preset pitch across mute, solo, morph and the bar seam', async (t) => {
  const song = blank()
  song.morph = 100
  song.swing = 60
  const lane = song.tracks[4]!
  lane.muted = true
  song.tracks[2]!.solo = true
  const { engine, clock, starts, recordings } = fakeAudio(t, song)
  await engine.start()
  clock.now = 0.02 + 2 - stepSeconds(song, 15) * 0.45
  t.mock.timers.tick(22)
  assert.equal(engine.overdub(4, false), 0)
  assert.equal(starts.length, 6)
  assert.equal(starts[0], clock.now)
  assert.ok(lane.muted && song.tracks[2]!.solo)
  lane.muted = false
  song.tracks[2]!.solo = false
  lane.b[0] = 1
  clock.now += 2
  t.mock.timers.tick(22)
  assert.equal(recordings[0]!.buffer, recordings[6]!.buffer)
  assert.equal(recordings[0]!.gain, recordings[6]!.gain)
})

test('a queued hit already sent to a delayed audio device is not played twice', async (t) => {
  const song = blank()
  song.swing = 0
  song.tracks[0]!.a[1] = 2
  const { engine, clock, starts, stops } = fakeAudio(t, song)
  await engine.start()
  clock.now = 0.08
  t.mock.timers.tick(22)
  assert.equal(starts.length, 1)
  clock.now = 0.24
  clock.audible = 0.11
  assert.equal(engine.overdub(0, true), 1)
  assert.equal(starts.length, 1)
  assert.equal(stops.length, 0)
})
