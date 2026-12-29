import { zipSync } from 'fflate'
import { exportWav } from './export.ts'
import { voices, type Song } from './types.ts'

export async function exportStems(song: Song, bars: number): Promise<Blob> {
  const files: Record<string, Uint8Array> = {}
  // Рендерим по очереди, чтобы на длинной аранжировке не держать в памяти
  // одновременно все десять каналов с плавающей точкой.
  for (const [voice, name] of voices.entries()) {
    // Solo оставляем у всех дорожек. Даже заглушённое соло по-прежнему
    // исключает остальные голоса из микса. Тишина тоже занимает весь файл.
    const tracks = song.tracks.map((lane, i) => (voice === i ? lane : { ...lane, muted: true }))
    const wav = exportWav({ ...song, tracks }, bars)
    const prefix = String(voice + 1).padStart(2, '0')
    files[`${prefix}-${name}.wav`] = new Uint8Array(await wav.arrayBuffer())
  }
  const zip = zipSync(files, { level: 0 })
  return new Blob([zip], { type: 'application/zip' })
}
