import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { clipFormats, fps, type ClipScore, type ClipSettings } from './clip.ts'
import { paintClip } from './clipArt.ts'

interface ClipRender {
  score: ClipScore
  settings: ClipSettings
  pcm: AudioBuffer
  signal: AbortSignal
  progress: (fraction: number) => void
  context?: AudioContext
}
const videoQuality = new Quality({ bitrate: 5_000_000 })
const audioQuality = new Quality({ bitrate: 192_000 })
const unavailable = () => new DOMException('No supported AV codec pair', 'NotSupportedError')
type Movie = { blob: Blob; ext: 'mp4' | 'webm' }

// Без WebCodecs записываем поток в реальном времени. Никаких запросов к
// микрофону: звук идёт из буфера синтезатора в отдельный MediaStream.
async function record(
  canvas: HTMLCanvasElement,
  draw: (time: number) => void,
  options: ClipRender,
): Promise<Movie> {
  const { signal, pcm, context, progress } = options
  signal.throwIfAborted()
  if (
    !context ||
    context.state !== 'running' ||
    typeof MediaRecorder === 'undefined' ||
    !canvas.captureStream
  )
    throw unavailable()
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4'].find((m) =>
    MediaRecorder.isTypeSupported(m),
  )
  if (!mimeType) throw unavailable()
  const ext = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm'
  const bus = context.createMediaStreamDestination()
  const sound = context.createBufferSource()
  sound.buffer = pcm
  sound.connect(bus)
  const stream = canvas.captureStream(fps)
  for (const track of bus.stream.getAudioTracks()) stream.addTrack(track)
  const parts: Blob[] = []
  let recorder: MediaRecorder | undefined
  let id = 0
  let started = false
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 5_000_000,
      audioBitsPerSecond: 192_000,
    })
    const rec = recorder
    await new Promise<void>((resolve, reject) => {
      const cancel = () => fail(new DOMException('', 'AbortError'))
      const hidden = () => {
        if (document.hidden || context.state !== 'running')
          fail(new DOMException('Interrupted', 'InvalidStateError'))
      }
      const cleanup = () => {
        signal.removeEventListener('abort', cancel)
        document.removeEventListener('visibilitychange', hidden)
        context.removeEventListener('statechange', hidden)
      }
      const fail = (e: unknown) => {
        cleanup()
        reject(e)
      }
      rec.ondataavailable = (ev) => {
        if (ev.data.size) parts.push(ev.data)
      }
      rec.onstop = () => {
        cleanup()
        resolve()
      }
      rec.onerror = () => fail(unavailable())
      signal.addEventListener('abort', cancel, { once: true })
      document.addEventListener('visibilitychange', hidden)
      context.addEventListener('statechange', hidden)
      try {
        draw(0)
        rec.start()
        const origin = context.currentTime
        sound.onended = () => {
          if (rec.state === 'recording') rec.stop()
        }
        sound.start(origin)
        started = true
        const tick = () => {
          if (signal.aborted || rec.state !== 'recording') return
          try {
            const elapsed = context.currentTime - origin
            draw(elapsed)
            progress(Math.min(0.99, elapsed / pcm.duration))
            id = requestAnimationFrame(tick)
          } catch (e) {
            fail(e)
          }
        }
        id = requestAnimationFrame(tick)
      } catch (e) {
        fail(e)
      }
    })
    signal.throwIfAborted()
    if (!parts.length) throw unavailable()
    return { blob: new Blob(parts, { type: 'video/' + ext }), ext }
  } finally {
    cancelAnimationFrame(id)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    sound.onended = null
    if (started) sound.stop()
    sound.disconnect()
    bus.disconnect()
    for (const track of stream.getTracks()) track.stop()
  }
}

export async function renderClip(options: ClipRender): Promise<Movie> {
  const { signal, settings, score, pcm, progress } = options
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  const [width, height] = clipFormats[settings.format]
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw unavailable()
  const draw = (s: number) => paintClip(c, score, settings, s, pcm)
  if (typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined') {
    const pairs = [
      ['avc', 'aac'],
      ['vp9', 'opus'],
      ['vp8', 'opus'],
    ] as const
    for (const [videoCodec, audioCodec] of pairs) {
      const [video, audio] = await Promise.all([
        canEncodeVideo(videoCodec, { width, height, frameRate: fps, quality: videoQuality }).catch(
          () => false,
        ),
        canEncodeAudio(audioCodec, {
          sampleRate: pcm.sampleRate,
          numberOfChannels: 2,
          quality: audioQuality,
        }).catch(() => false),
      ])
      signal.throwIfAborted()
      if (!video || !audio) continue
      const target = new BufferTarget()
      const ext = videoCodec === 'avc' ? 'mp4' : 'webm'
      const output = new Output({
        format: ext === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
        target,
      })
      const visual = new CanvasSource(canvas, {
        codec: videoCodec,
        quality: videoQuality,
        latencyMode: 'quality',
      })
      const sound = new AudioBufferSource({ codec: audioCodec, quality: audioQuality })
      output.addVideoTrack(visual)
      output.addAudioTrack(sound)
      output.setMetadataTags({ title: settings.title, artist: settings.artist })
      const abort = () => {
        void output.cancel().catch(() => {})
      }
      signal.addEventListener('abort', abort, { once: true })
      let frames = 0
      try {
        await output.start()
        // Два источника работают одновременно. У каждого кадра своё абсолютное
        // время, поэтому скорость рендера не меняет ни длительность, ни свинг.
        await Promise.all([
          sound.add(pcm).then(() => sound.close()),
          (async () => {
            for (let i = 0; i < score.frames; i++) {
              signal.throwIfAborted()
              if (output.state !== 'started') throw unavailable()
              const time = i / fps
              draw(time)
              await visual.add(time, Math.min(1 / fps, pcm.duration - time))
              frames++
              if (i % 3 === 0) progress(i / score.frames)
              if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0))
            }
            visual.close()
          })(),
        ])
        signal.throwIfAborted()
        await output.finalize()
        signal.throwIfAborted()
        if (!target.buffer?.byteLength) throw unavailable()
        return { blob: new Blob([target.buffer], { type: 'video/' + ext }), ext }
      } catch (e) {
        if (output.state !== 'finalized') await output.cancel().catch(() => {})
        signal.throwIfAborted()
        if (frames > 2) throw e
      } finally {
        signal.removeEventListener('abort', abort)
      }
    }
  }
  return record(canvas, draw, options)
}
