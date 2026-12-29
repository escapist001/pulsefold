import { hitsAt, presets } from './model.ts'
import { steps, voices, type Song } from './types.ts'

export const maxMidiBytes = 2 * 1024 * 1024

function invalid(): never {
  throw new Error('Invalid or unsupported MIDI file')
}

// Каждый блок читает только свои байты. Повреждённая длина события не
// позволит разобрать заголовок следующей дорожки как продолжение ноты.
function reader(bytes: Uint8Array) {
  let pos = 0
  function take(length: number) {
    if (pos + length > bytes.length) invalid()
    pos += length
    return bytes.subarray(pos - length, pos)
  }
  function byte() {
    if (pos >= bytes.length) invalid()
    return bytes[pos++]
  }
  function number(length: number) {
    let n = 0
    for (let i = 0; i < length; i++) n = n * 256 + byte()
    return n
  }
  function vlq() {
    let n = 0
    for (let i = 0; i < 4; i++) {
      const b = byte()
      n = n * 128 + (b & 127)
      if (b < 128) return n
    }
    return invalid()
  }
  function chunk(tag: string) {
    for (const char of tag) if (byte() !== char.charCodeAt(0)) invalid()
    return take(number(4))
  }
  return { byte, number, chunk, take, vlq, done: () => pos === bytes.length }
}

function voiceFor(channel: number, key: number) {
  if (channel !== 9) return key < 60 ? 3 : 4
  if (key === 35 || key === 36) return 0
  if ((key >= 37 && key <= 41) || [43, 45, 47, 48, 50].includes(key)) return 1
  return 2
}

type Bar = { index: number; velocity: Uint8Array; pitch: Uint8Array }

// Инструмент меняет высоту по фразе, произвольную мелодию не хранит.
// Сравниваем только слышимые ноты. Для собственного экспорта обычно
// удаётся подобрать точное совпадение, даже если исходный пресет неизвестен.
function fitPhrase(song: Song, bars: Bar[]) {
  if (!bars.some((bar) => bar.velocity.subarray(steps * 3).some(Boolean))) return
  let best = Infinity
  for (const { preset } of presets) {
    for (let root = 0; root < 12; root++) {
      let error = 0
      for (const [i, bar] of bars.entries()) {
        const sample = { ...song, preset, root, morph: i * 100 }
        for (let step = 0; step < steps; step++) {
          for (const { voice, note } of hitsAt(sample, step)) {
            if (voice < 3) continue
            const distance = Math.abs(note - bar.pitch[voice * steps + step])
            error += Math.min(distance % 12, 12 - (distance % 12)) * 128 + distance
          }
        }
      }
      if (error < best) {
        best = error
        song.preset = preset
        song.root = root
      }
      if (!error) return
    }
  }
}

function title(name: string) {
  const clean = name
    .split(/[\\/]/)
    .pop()!
    .replace(/\.midi?$/i, '')
    .replace(/[^\p{L}\p{N}\p{M} _-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return Array.from(clean).slice(0, 30).join('').trim() || 'MIDI'
}

export function importMidi(bytes: Uint8Array, name: string): Song {
  if (bytes.length > maxMidiBytes) invalid()
  const file = reader(bytes)
  const header = reader(file.chunk('MThd'))
  const format = header.number(2)
  const count = header.number(2)
  const ppq = header.number(2)
  if (format > 1 || !count || count > 256 || (!format && count !== 1) || !ppq || ppq >= 0x8000) invalid()

  let tempoTick = Infinity
  let bpm = 120
  const bars: Bar[] = []
  function note(tick: number, channel: number, key: number, velocity: number) {
    const grid = Math.round((tick * 4) / ppq)
    const index = Math.floor(grid / steps)
    // В формате 1 последний трек может начинаться раньше первого.
    // Держим только два самых ранних звучащих такта, даже при длинной паузе.
    if (bars.length === 2 && index > bars[1].index) return
    let bar = bars.find((item) => item.index === index)
    if (!bar) {
      const size = steps * voices.length
      bar = { index, velocity: new Uint8Array(size), pitch: new Uint8Array(size) }
      bars.push(bar)
      bars.sort((a, b) => a.index - b.index)
      if (bars.length > 2) bars.pop()
    }
    const at = voiceFor(channel, key) * steps + (grid % steps)
    if (velocity > bar.velocity[at]) {
      bar.velocity[at] = velocity
      bar.pitch[at] = key
    }
  }

  for (let i = 0; i < count; i++) {
    const track = reader(file.chunk('MTrk'))
    let tick = 0
    let status = 0
    while (true) {
      tick += track.vlq()
      const first = track.byte()
      if (first === 0xff) {
        status = 0
        const type = track.byte()
        const len = track.vlq()
        if (type === 0x2f) {
          if (len !== 0 || !track.done()) invalid()
          break
        }
        if (type === 0x51) {
          if (len !== 3) invalid()
          const micros = track.number(3)
          if (!micros) invalid()
          if (tick < tempoTick) {
            tempoTick = tick
            bpm = Math.max(60, Math.min(180, Math.round(60_000_000 / micros)))
          }
        } else {
          const data = track.take(len)
          if (type === 0x58 && (len !== 4 || data[0] !== 4 || data[1] !== 2)) invalid()
        }
        continue
      }
      if (first === 0xf0 || first === 0xf7) {
        status = 0
        track.take(track.vlq())
        continue
      }
      // При running status повторный статус опускают. Служебные события
      // выше обнуляют его, поэтому данные после них требуют нового статуса.
      if (first >= 128) status = first
      if (!status || status >= 0xf0) invalid()
      const kind = status >> 4
      const key = first < 128 ? first : track.byte()
      const value = kind === 12 || kind === 13 ? 0 : track.byte()
      if (key >= 128 || value >= 128) invalid()
      if (kind === 9 && value) note(tick, status & 15, key, value)
    }
  }
  if (!file.done() || !bars.length) invalid()

  const tracks = voices.map((_, voice) => {
    const levels = (bar: Bar) =>
      Array.from(bar.velocity.subarray(voice * steps, (voice + 1) * steps), (v) =>
        v >= 100 ? 2 : Number(v > 0),
      )
    return {
      a: levels(bars[0]),
      b: levels(bars[1] ?? bars[0]),
      volume: presets[0].tracks[voice].volume,
      muted: false,
      solo: false,
      locked: false,
    }
  })
  const song = { name: title(name), bpm, tracks, swing: 0, root: 0, morph: 0, preset: 0 }
  fitPhrase(song, bars)
  return song
}
