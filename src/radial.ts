import { velocityAt } from './model.ts'
import type { Bank, Song } from './types.ts'

export const colors = ['#ff5835', '#ffbd32', '#41d9ad', '#4daaff', '#b690ff']
export const pitch = Math.PI / 8
export const radius = (row: number) => 235 - row * 36
export const padAngle = (step: number) => Math.PI / 2 - step * pitch
export const playKey = 80

export function locate(x: number, y: number) {
  const r = Math.hypot(x, y)
  if (r <= 66) return playKey
  const row = Math.round((radius(0) - r) / 36)
  if (row < 0 || row > 4) return -1
  return row * 16 + ((Math.round((Math.PI / 2 - Math.atan2(y, x)) / pitch) + 16) % 16)
}
export function readPads(song: Song, bank: Bank) {
  const hasSolo = song.tracks.some((t) => t.solo)
  return song.tracks.flatMap((track, row) =>
    track[bank].map((level, i) => {
      const audible = (!hasSolo || track.solo) && !track.muted && track.volume > 0
      return {
        color: colors[row],
        strength: velocityAt(track, i, song.morph) * (audible ? 1 : 0.22),
        level,
        audible,
      }
    }),
  )
}
export type PadData = ReturnType<typeof readPads>
export type WheelState = {
  pads: PadData
  down: number
  over: number
  playing: boolean
  tilt: boolean
  separated: boolean
  step: number
  x: number
  y: number
  reduced: boolean
}
export interface Wheel {
  update: (state: WheelState) => void
  hit: (x: number, y: number) => number
  dispose: () => void
}
