import { arrangedBars, atBar, hitsAt, stepSeconds } from './model.ts'
import { steps, voices, type Hit, type Song } from './types.ts'

export const clipFormats = {
  '1:1': [1080, 1080],
  '9:16': [1080, 1920],
  '16:9': [1920, 1080],
} as const
export type ClipFormat = keyof typeof clipFormats
export type ClipStyle = 'orbit' | 'bloom' | 'echo'
export type ClipSettings = { format: ClipFormat; style: ClipStyle; title: string; artist: string }
export const clipRate = 48000
export const fps = 30
export type ClipStep = { time: number; duration: number; hits: Hit[] }
export type ClipScore = {
  cells: ClipStep[]
  bars: number
  seconds: number
  bpm: number
  frames: number
  silent: boolean
}

// Сначала строим партитуру тем же способом, что в renderLoop. Визуальный шаг
// привязан к началу звука, в том числе у сдвинутых свингом нот.
export function clipScore(song: Song, repeats: number): ClipScore {
  const count = arrangedBars(song)
  if (!count && ![1, 2, 4, 8].includes(repeats)) throw new RangeError('Invalid repeat count')
  const bars = count || repeats
  const cells: ClipStep[] = []
  for (let i = 0; i < bars; i++) {
    const section = atBar(song, i)
    let time = i * (240 / song.bpm)
    for (let n = 0; n < steps; n++) {
      const duration = stepSeconds(song, n)
      cells.push({ time, duration, hits: hitsAt(section, n) })
      time += duration
    }
  }
  const seconds = Math.round(((bars * 240) / song.bpm) * clipRate) / clipRate
  return {
    bars,
    seconds,
    cells,
    bpm: song.bpm,
    frames: Math.ceil(seconds * fps),
    silent: cells.every((c) => !c.hits.length),
  }
}

export function clipPosition(score: ClipScore, seconds: number) {
  const t = Math.max(0, Math.min(seconds, score.seconds - 1 / clipRate))
  const bar = Math.min(score.bars - 1, Math.floor(((t + 1e-10) * score.bpm) / 240))
  const start = bar * steps
  let step = 0
  while (step + 1 < steps && score.cells[start + step + 1].time <= t) step++
  const current = score.cells[start + step]
  const part = Math.max(0, Math.min(1, (t - current.time) / current.duration))
  const energy = voices.map(() => 0)
  const tones = voices.map(() => 0)
  // Хвост последнего удара заходит на первый кадр так же, как эхо в аудио.
  const length = score.cells.length
  for (let n = 0; n < length; n++) {
    const index = start + step - n
    const cell = score.cells[(index + length) % length]
    const age = t - cell.time + (index < 0 ? score.seconds : 0)
    if (age > 1.6) break
    for (const hit of cell.hits) {
      if (energy[hit.voice]) continue
      energy[hit.voice] = Math.sqrt(hit.velocity) * Math.exp(-age * [5.5, 6.8, 11, 4.2, 4.8][hit.voice])
      tones[hit.voice] = hit.note
    }
  }
  return {
    bar,
    step,
    t,
    phase: (step + part) / steps,
    energy,
    tones,
    pattern: score.cells.slice(start, start + steps),
  }
}

export type ClipMoment = ReturnType<typeof clipPosition>
export const clipTime = (seconds: number) => {
  const deci = Math.round(seconds * 10)
  return (
    Math.floor(deci / 600) + ':' + String(Math.floor(deci / 10) % 60).padStart(2, '0') + '.' + (deci % 10)
  )
}

export function clipFile(title: string, settings: ClipSettings) {
  return (
    (title
      .trim()
      .replace(/[^\p{L}\p{N}-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 54) || 'Pulsefold') +
    '-' +
    settings.style +
    '-' +
    settings.format.replace(':', 'x')
  )
}
