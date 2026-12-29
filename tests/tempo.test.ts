import test from 'node:test'
import assert from 'node:assert/strict'
import { silent, tap, readTempo } from '../src/tempo.ts'

test('manual tempo accepts only whole BPM in the instrument range', () => {
  for (const n of [60, 99, 120, 180]) assert.equal(readTempo(String(n)), n)
  for (const s of ['', '5', '59', '181', '123.5', '1e2', 'NaN', ' 96', '12-'])
    assert.equal(readTempo(s), null)
})

test('two taps give the first estimate, more smooth out small timing errors', () => {
  const first = tap(silent, 0)
  assert.equal(first.bpm, null)
  assert.equal(tap(first, 500).bpm, 120)
  assert.equal([0, 495, 1003, 1501, 2000].reduce(tap, silent).bpm, 120)
  assert.equal([0, 1000].reduce(tap, silent).bpm, 60)
  assert.equal([0, 333, 667, 1000].reduce(tap, silent).bpm, 180)
})

test('bounce and missed beats are ignored; a pause starts a new phrase', () => {
  const seq = [0, 500, 530, 1500, 2000].reduce(tap, silent)
  assert.equal(seq.count, 4)
  assert.equal(seq.bpm, 120)
  assert.equal(tap(seq, 3501).count, 1)
  assert.equal(tap(seq, 3501).bpm, null)
  assert.equal(tap(seq, Number.NaN), seq)
  assert.equal(tap(seq, 1900), seq)
})

test('tap history is bounded and follows a new tempo without resetting the count', () => {
  const times = Array.from({ length: 100 }, (_, i) => (i <= 80 ? i * 500 : 40000 + (i - 80) * 750))
  const result = times.reduce(tap, silent)
  assert.equal(result.count, 100)
  assert.equal(result.times.length, 9)
  assert.equal(result.bpm, 80)
})
