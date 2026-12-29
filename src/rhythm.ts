import { steps, type Bank, type Song } from './types.ts'

// Остаток переходит через ноль ровно count раз за цикл. Первый удар
// приходится на начало, а интервалы отличаются максимум на один шаг.
const pulse = (index: number, count: number, length: number) => (index * count) % length < count

export function rhythm(hits: number, offset: number, accents: number): number[] {
  if (!Number.isInteger(hits) || hits < 1 || hits > steps) throw new RangeError('Invalid hit count')
  if (!Number.isInteger(offset) || offset < 0 || offset >= steps) throw new RangeError('Invalid offset')
  if (!Number.isInteger(accents) || accents < 0 || accents > hits)
    throw new RangeError('Invalid accent count')

  const notes = Array<number>(steps).fill(0)
  let hit = 0
  for (let step = 0; step < steps; step++) {
    if (!pulse(step, hits, steps)) continue
    // Акценты распределяем по уже выбранным ударам, пропуская паузы.
    notes[(step + offset) % steps] = pulse(hit, accents, hits) ? 2 : 1
    hit++
  }
  return notes
}

export function withRhythm(song: Song, row: number, bank: Bank, notes: number[]): Song {
  const track = song.tracks[row]
  if (!track || track.locked || notes.length !== steps || (bank !== 'a' && bank !== 'b')) return song
  for (const note of notes) {
    if (note !== 0 && note !== 1 && note !== 2) return song
  }
  if (track[bank].every((note, i) => note === notes[i])) return song

  // Черновик в редакторе может измениться после применения. Храним копию
  // выбранной партии, чтобы последующие правки не затрагивали историю.
  const tracks = song.tracks.slice()
  tracks[row] = { ...track, [bank]: notes.slice() }
  return { ...song, tracks }
}
