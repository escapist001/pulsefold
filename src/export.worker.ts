import type { Song } from './types.ts'
import { exportMidi, exportWav } from './export.ts'

import { exportStems } from './stems.ts'
export type ExportRequest = { song: Song; bars: number; format: 'wav' | 'mid' | 'zip' }

self.onmessage = async ({ data: { song, bars, format } }: MessageEvent<ExportRequest>) => {
  const file =
    format === 'zip'
      ? await exportStems(song, bars)
      : format === 'wav'
        ? exportWav(song, bars)
        : exportMidi(song, bars)
  self.postMessage(file)
}
self.onunhandledrejection = () => self.postMessage(null)
