import type { Song } from './types.ts'
import { exportMidi, exportWav } from './export.ts'

export type ExportRequest = { song: Song; bars: number; format: 'wav' | 'mid' }

self.onmessage = ({ data: { song, bars, format } }: MessageEvent<ExportRequest>) => {
  const file = format === 'wav' ? exportWav(song, bars) : exportMidi(song, bars)
  self.postMessage(file)
}
