export function readTempo(input: string): number | null {
  const bpm = Number(input)
  return /^\d{2,3}$/.test(input) && bpm >= 60 && bpm <= 180 ? bpm : null
}

export type TapSequence = { count: number; times: number[]; bpm: number | null }
export const silent: TapSequence = { count: 0, times: [], bpm: null }

export function tap(sequence: TapSequence, now: number): TapSequence {
  if (!Number.isFinite(now)) return sequence
  const last = sequence.times.at(-1)
  // После паузы можно сразу задать другой ритм. Дребезг кнопки не считаем ударом.
  if (last === undefined || now - last > 1500) return { count: 1, times: [now], bpm: null }
  if (now - last < 180) return sequence
  const times = [...sequence.times.slice(-8), now]
  const gaps = times.slice(1).map((time, i) => time - times[i])
  // При пропущенном ударе не сбиваем уже набранный темп.
  const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
  const beats = gaps.length < 3 ? gaps : gaps.filter((gap) => Math.abs(gap - median) <= median * 0.25)
  const bpm = Math.round((60000 * beats.length) / beats.reduce((a, b) => a + b, 0))
  return { count: sequence.count + 1, times, bpm }
}
