import { renderLoop } from './audio.ts'
import { arrangedBars, atBar, hitsAt, stepSeconds } from './model.ts'
import { steps, voices, type Song } from './types.ts'

const sampleRate = 44_100
const ticksPerBeat = 960
const ticksPerBar = ticksPerBeat * 4
const encoder = new TextEncoder()

function checkBars(song: Song, bars: number) {
  if (bars === 16 && arrangedBars(song)) return
  if (![1, 2, 4, 8].includes(bars)) throw new RangeError('Expected 1, 2, 4 or 8 bars')
}

function pcm16(sample: number): number {
  // При +1 прямое преобразование в int16 сменило бы знак сигнала.
  return Math.max(-32768, Math.min(32767, Math.round(sample * 32768)))
}

export function exportWav(song: Song, bars: number): Blob {
  checkBars(song, bars)
  const [left, right] = renderLoop(song, bars, sampleRate)
  const blockAlign = 4 // Два канала по 16 бит в одном кадре.
  const size = left.length * blockAlign
  const bytes = new Uint8Array(44 + size)
  const view = new DataView(bytes.buffer)

  bytes.set(encoder.encode('RIFF'), 0)
  view.setUint32(4, size + 36, true)
  bytes.set(encoder.encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // Линейный PCM
  view.setUint16(22, 2, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  bytes.set(encoder.encode('data'), 36)
  view.setUint32(40, size, true)

  for (let i = 0, offset = 44; i < left.length; i++, offset += blockAlign) {
    view.setInt16(offset, pcm16(left[i]!), true)
    view.setInt16(offset + 2, pcm16(right[i]!), true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

// Дельты MIDI состоят из групп по семь бит. Старший бит сообщает о продолжении.
function vlq(value: number): number[] {
  const bytes = [value & 0x7f]
  for (let n = value >>> 7; n; n >>>= 7) bytes.unshift((n & 0x7f) | 0x80)
  return bytes
}

function trackName(name: string) {
  const bytes = encoder.encode(name)
  return [0, 0xff, 0x03, ...vlq(bytes.length), ...bytes]
}

function track(body: number[], rest: number): Uint8Array<ArrayBuffer> {
  // Даже пустая партия занимает все такты. При импорте дорожки остаются одной длины.
  body.push(...vlq(rest), 0xff, 0x2f, 0)
  const bytes = new Uint8Array(8 + body.length)
  bytes.set(encoder.encode('MTrk'))
  new DataView(bytes.buffer).setUint32(4, body.length)
  bytes.set(body, 8)
  return bytes
}

export function exportMidi(song: Song, bars: number): Blob {
  checkBars(song, bars)
  const total = bars * ticksPerBar
  const tempo = Math.round(60_000_000 / song.bpm)
  const conductor = track(
    [
      ...trackName(song.name),
      0,
      0xff,
      0x51,
      3,
      tempo >>> 16,
      (tempo >>> 8) & 255,
      tempo & 255,
      0,
      0xff,
      0x58,
      4,
      4,
      2,
      24,
      8,
    ],
    total,
  )

  // Берём времена из живого секвенсора. Округление абсолютных позиций внутри
  // такта удерживает границы тактов на месте даже при дробном сдвиге swing.
  let elapsed = 0
  const grid = Array.from({ length: steps }, (_, step) => {
    const start = Math.round(elapsed)
    elapsed += (stepSeconds(song, step) * song.bpm * ticksPerBeat) / 60
    return { start, length: Math.round(elapsed) - start }
  })
  const score = Array.from({ length: bars }, (_, b) => {
    const section = atBar(song, b)
    return grid.map(({ start, length }, step) => ({
      tick: b * ticksPerBar + start,
      length,
      hits: hitsAt(section, step),
    }))
  })

  const parts = voices.map((name, voice) => {
    // В General MIDI ударные играют на канале 10, номера каналов в файле идут с нуля.
    const channel = voice < 3 ? 9 : voice - 3
    const body = trackName(name)
    if (voice === 3) body.push(0, 0xc0 | channel, 38) // Synth Bass 1
    if (voice === 4) body.push(0, 0xc0 | channel, 12) // Marimba
    let cursor = 0
    for (const bar of score) {
      for (const { tick, length, hits } of bar) {
        const hit = hits.find((h) => h.voice === voice)
        if (!hit || hit.velocity <= 0) continue
        const velocity = Math.max(1, Math.min(127, Math.round(hit.velocity * 127)))
        // Отпускаем ноту до следующей атаки, чтобы синтезаторы различали повторы.
        const duration = Math.round(length * (channel === 9 ? 0.4 : 0.9))
        body.push(...vlq(tick - cursor), 0x90 | channel, hit.note, velocity)
        body.push(...vlq(duration), 0x80 | channel, hit.note, 0)
        cursor = tick + duration
      }
    }
    return track(body, total - cursor)
  })

  const header = new Uint8Array(14)
  header.set(encoder.encode('MThd'))
  const view = new DataView(header.buffer)
  view.setUint32(4, 6)
  view.setUint16(8, 1) // SMF 1 позволяет открыть инструменты отдельными дорожками.
  view.setUint16(10, parts.length + 1)
  view.setUint16(12, ticksPerBeat)
  return new Blob([header, conductor, ...parts], { type: 'audio/midi' })
}
