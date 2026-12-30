import { renderLoop } from './audio.ts'
import { clipRate } from './clip.ts'
import type { Song } from './types.ts'

// Для клипа нужны исходные каналы без повторного кодирования WAV.
self.onmessage = ({ data: { song, bars } }: MessageEvent<{ song: Song; bars: number }>) => {
  const channels = renderLoop(song, bars, clipRate)
  self.postMessage(channels, { transfer: channels.map((c) => c.buffer) })
}
