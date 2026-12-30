import { useState, useLayoutEffect, useRef } from 'react'
import { clipRate, type ClipScore } from './clip.ts'
import type { Song } from './types.ts'

export function useClipAudio(song: Song, score: ClipScore) {
  const [loaded, setLoaded] = useState<{ score: ClipScore; pcm?: AudioBuffer }>()
  useLayoutEffect(() => {
    if (score.silent) return
    let worker: Worker | undefined
    let active = true
    const fail = () => {
      if (active) setLoaded({ score })
      worker?.terminate()
    }
    try {
      worker = new Worker(new URL('./clip.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<[Float32Array, Float32Array]>) => {
        if (!active) return
        try {
          const pcm = new AudioBuffer({ sampleRate: clipRate, numberOfChannels: 2, length: data[0].length })
          data.forEach((v, i) => pcm.getChannelData(i).set(v))
          setLoaded({ score, pcm })
          worker?.terminate()
        } catch {
          fail()
        }
      }
      worker.onerror = worker.onmessageerror = fail
      worker.postMessage({ song, bars: score.bars })
    } catch {
      fail()
    }
    return () => {
      active = false
      worker?.terminate()
    }
  }, [song, score])
  return loaded?.score === score ? loaded : undefined
}

// Время для картинки даёт аудиоконтекст. При перемотке меняем один
// источник с готовым PCM, без перезапуска синтеза и накопления дорожек.
export function useClipPlayer(pcm: AudioBuffer | undefined, master: number, score: ClipScore) {
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const ctx = useRef<AudioContext | null>(null)
  const active = useRef<AudioBufferSourceNode | null>(null)
  const monitor = useRef<GainNode | null>(null)
  const pending = useRef(0)
  const frame = useRef(0)
  function reset() {
    pending.current++
    cancelAnimationFrame(frame.current)
    if (active.current) {
      active.current.stop()
      active.current.disconnect()
      active.current = null
      monitor.current?.disconnect()
      monitor.current = null
    }
  }
  function stop() {
    reset()
    setPlaying(false)
  }
  // Перемотка доступна ещё во время сведения. Когда буфер готов, оставляем
  // выбранную долю на месте. Сбрасываем позицию лишь при смене партитуры.
  useLayoutEffect(() => {
    setTime(0)
    setPlaying(false)
    return reset
  }, [score])
  useLayoutEffect(
    () => () => {
      void ctx.current?.close().catch(() => {})
      ctx.current = null
    },
    [],
  )
  function context() {
    return (ctx.current ??= new AudioContext({ latencyHint: 'interactive' }))
  }
  async function start(at: number) {
    if (!pcm) return
    reset()
    const id = pending.current
    setFailed(false)
    setPlaying(true)
    try {
      const audio = context()
      if (audio.state !== 'running') await audio.resume()
      if (pending.current !== id) return
      const source = audio.createBufferSource()
      source.buffer = pcm
      source.loop = true
      const gain = audio.createGain()
      gain.gain.value = master / 100
      source.connect(gain)
      gain.connect(audio.destination)
      const origin = audio.currentTime
      source.start(origin, at)
      active.current = source
      monitor.current = gain
      const tick = () => {
        if (id !== pending.current) return
        setTime((audio.currentTime - origin + at) % pcm.duration)
        frame.current = requestAnimationFrame(tick)
      }
      tick()
    } catch {
      if (pending.current === id) {
        stop()
        setFailed(true)
      }
    }
  }
  function seek(at: number) {
    setTime(at)
    if (playing) void start(at)
  }
  return { playing, failed, time, stop, seek, toggle: () => (playing ? stop() : void start(time)), context }
}
