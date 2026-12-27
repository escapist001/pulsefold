export const voices = ['Kick', 'Snare', 'Hi-hat', 'Bass', 'Pluck'] as const
export const steps = 16
export type Bank = 'a' | 'b'
export interface Track {
  a: number[] // 16 значений, 0 — пауза, 1 — обычный удар, 2 — акцент
  b: number[]
  volume: number // 0..100
  muted: boolean
  solo: boolean
  locked: boolean
}
export interface Song {
  name: string
  preset: number // 0..5, определяет обложку
  bpm: number // 60..180
  swing: number // 0..60, сдвиг нечётного индекса на swing / 200 шага
  morph: number // 0..100
  root: number // 0..11, C..B
  tracks: Track[] // в порядке voices
}
export type Hit = { voice: number; step: number; velocity: number; note: number }
